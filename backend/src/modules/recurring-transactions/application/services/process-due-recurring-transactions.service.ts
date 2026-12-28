import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
  extractOperationalErrorCode,
  sanitizeOperationalErrorMessage,
  type IOperationalFailureRecorder,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import type {
  DueRecurringRuleCursor,
  IRecurringProcessingRepository,
  ProcessDueRecurringResult,
  ProcessSingleRuleResult,
} from "../../domain/interfaces/recurring-processing.interfaces.js";
import { getSaoPauloCivilDateKey } from "../../domain/services/recurrence-schedule.calculator.js";
import type { IRecurringRuleExecutionDispatcher } from "../interfaces/recurring-rule-execution-dispatcher.interface.js";

export const RECURRING_BATCH_SIZE = 100;
export const RECURRING_BATCH_CONCURRENCY = 5;
export const MAX_OCCURRENCES_PER_RULE_PER_RUN = 31;

export class ProcessDueRecurringTransactionsService {
  constructor(
    private readonly processingRepository: IRecurringProcessingRepository,
    private readonly dispatcher: IRecurringRuleExecutionDispatcher,
    private readonly logger: AppLogger,
    private readonly notificationsService?: NotificationsService,
    private readonly failureRecorder?: IOperationalFailureRecorder,
  ) {}

  /** Varre recorrências ativas vencidas em lotes de cursor e gera transações pendentes idempotentes. */
  async execute(now: Date = new Date()): Promise<ProcessDueRecurringResult> {
    const referenceDate = getSaoPauloCivilDateKey(now);
    const result: ProcessDueRecurringResult = {
      referenceDate,
      batchesProcessed: 0,
      rulesScanned: 0,
      rulesProcessed: 0,
      transactionsCreated: 0,
      rulesClosed: 0,
      rulesSkippedLocked: 0,
      rulesSkippedInactiveEntity: 0,
      rulesFailed: 0,
    };

    this.logger.info({
      event: "recurring_transactions.batch.started",
      module: "recurring-transactions",
      message: `Iniciando processamento automático de recorrências para ${referenceDate}.`,
      context: { operation: "execute" },
    });

    let cursor: DueRecurringRuleCursor | undefined;

    while (true) {
      const batch = await this.processingRepository.findDueRuleBatch({
        asOfDate: referenceDate,
        batchSize: RECURRING_BATCH_SIZE,
        ...(cursor ? { cursor } : {}),
      });

      if (batch.length === 0) {
        break;
      }

      result.batchesProcessed += 1;
      result.rulesScanned += batch.length;

      await this.dispatcher.dispatch(batch, async (ruleRef) => {
        try {
          const outcome = await this.processingRepository.processSingleRule({
            recurringId: ruleRef.id,
            asOfDate: referenceDate,
            maxOccurrences: MAX_OCCURRENCES_PER_RULE_PER_RUN,
            now,
          });

          applyOutcomeToSummary(result, outcome);

          if (outcome.occurrenceDatesGenerated.length > 0) {
            await this.notifyGeneratedBestEffort(outcome);
          }
        } catch (error) {
          result.rulesFailed += 1;
          const sanitizedMessage = sanitizeOperationalErrorMessage(error);
          this.logger.error({
            event: "recurring_transactions.rule.failed",
            module: "recurring-transactions",
            message: "Falha ao processar regra recorrente vencida.",
            context: {
              userId: ruleRef.userId,
              recurringTransactionId: ruleRef.id,
              operation: "processSingleRule",
            },
            error,
          });
          if (typeof this.processingRepository.recordRuleFailure === "function") {
            try {
              await this.processingRepository.recordRuleFailure({
                recurringId: ruleRef.id,
                errorMessage: sanitizedMessage,
                at: now,
              });
            } catch {
              // Melhor esforço: falha ao atualizar saúde da regra não deve interromper o lote.
            }
          }
          await this.failureRecorder?.record({
            source: OperationalFailureSource.RECURRING_PROCESSING,
            severity: OperationalFailureSeverity.ERROR,
            operation: "processSingleRule",
            userId: ruleRef.userId,
            entityType: "recurring_transaction",
            entityId: ruleRef.id,
            errorCode: extractOperationalErrorCode(error),
            errorMessage: sanitizedMessage,
            metadata: {
              nextRunDate: ruleRef.nextRunDate,
              referenceDate,
            },
          });
        }
      });

      const lastRule = batch[batch.length - 1]!;
      cursor = {
        id: lastRule.id,
        nextRunDate: lastRule.nextRunDate,
      };

      if (batch.length < RECURRING_BATCH_SIZE) {
        break;
      }
    }

    this.logger.info({
      event: "recurring_transactions.batch.completed",
      module: "recurring-transactions",
      message: "Processamento automático de recorrências concluído.",
      context: {
        count: result.transactionsCreated,
        operation: "execute",
      },
    });

    return result;
  }

  private async notifyGeneratedBestEffort(outcome: ProcessSingleRuleResult): Promise<void> {
    if (!this.notificationsService || outcome.occurrenceDatesGenerated.length === 0) {
      return;
    }

    const occurrenceDate =
      outcome.lastOccurrenceDate ??
      outcome.occurrenceDatesGenerated[outcome.occurrenceDatesGenerated.length - 1]!;
    const count = outcome.occurrenceDatesGenerated.length;
    const totalAmount = Number((outcome.amount * count).toFixed(2));

    try {
      await this.notificationsService.notifyRecurringTransactionGenerated({
        userId: outcome.userId,
        recurringTransactionId: outcome.recurringId,
        recurringName: outcome.recurringName,
        occurrenceDate,
        count,
        totalAmount,
        type: outcome.type,
      });
    } catch (error) {
      this.logger.warn({
        event: "notifications.emit-failed",
        module: "notifications",
        message: "Falha best-effort ao emitir notificação de lançamento recorrente gerado.",
        context: {
          userId: outcome.userId,
          recurringTransactionId: outcome.recurringId,
          operation: "notifyGeneratedBestEffort",
        },
        error,
      });
      await this.failureRecorder?.record({
        source: OperationalFailureSource.NOTIFICATION,
        severity: OperationalFailureSeverity.WARNING,
        operation: "notifyGeneratedBestEffort",
        userId: outcome.userId,
        entityType: "recurring_transaction",
        entityId: outcome.recurringId,
        errorCode: extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
        metadata: {
          occurrenceDate,
          count,
        },
      });
    }
  }
}

function applyOutcomeToSummary(
  summary: ProcessDueRecurringResult,
  outcome: ProcessSingleRuleResult,
): void {
  if (outcome.closedAfterRun) {
    summary.rulesClosed += 1;
  }

  switch (outcome.status) {
    case "PROCESSED":
      summary.rulesProcessed += 1;
      summary.transactionsCreated += outcome.occurrenceDatesGenerated.length;
      break;
    case "SKIPPED_LOCKED":
      summary.rulesSkippedLocked += 1;
      break;
    case "SKIPPED_INACTIVE_USER":
    case "SKIPPED_MISSING_ACCOUNT":
    case "SKIPPED_INACTIVE_ACCOUNT":
      summary.rulesSkippedInactiveEntity += 1;
      break;
    case "SKIPPED_DUPLICATE":
    case "NOT_DUE":
    case "NOT_FOUND":
      break;
  }
}
