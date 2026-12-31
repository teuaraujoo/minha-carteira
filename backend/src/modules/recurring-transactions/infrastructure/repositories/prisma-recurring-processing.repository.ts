import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../../../generated/prisma/client.js";
import {
  AccountStatus as PrismaAccountStatus,
  RecurringTransactionStatus as PrismaRecurringTransactionStatus,
  TransactionStatus as PrismaTransactionStatus,
  TransactionType as PrismaTransactionType,
} from "../../../../../generated/prisma/enums.js";
import {
  sanitizeOperationalErrorMessage,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import { applyDualAccountTransferBalances } from "../../../../shared/infrastructure/database/account-balance-transfer.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import {
  TransactionMapper,
  type TransactionRecord,
} from "../../../transactions/application/mappers/transaction.mapper.js";
import {
  decimalToNumber,
  RecurringTransactionMapper,
  type RecurringTransactionRecord,
} from "../../application/mappers/recurring-transaction.mapper.js";
import {
  RecurringFrequency,
  TransactionType,
} from "../../domain/enums/recurring-transaction.enums.js";
import type {
  DueRecurringRuleCursor,
  DueRecurringRuleRef,
  IRecurringProcessingRepository,
  ProcessRuleNowResult,
  ProcessSingleRuleResult,
} from "../../domain/interfaces/recurring-processing.interfaces.js";
import {
  civilDateKeyToUtcDate,
  computeNextOccurrenceDate,
  formatUtcCivilDateKey,
} from "../../domain/services/recurrence-schedule.calculator.js";

export interface PrismaRecurringProcessingScope {
  recurringTransaction: Pick<
    PrismaClient["recurringTransaction"],
    "findUnique" | "findFirst" | "update"
  >;
  transaction: Pick<PrismaClient["transaction"], "findFirst" | "create" | "update">;
  account: Pick<PrismaClient["account"], "update"> & {
    updateMany?: PrismaClient["account"]["updateMany"] | undefined;
  };
  $queryRaw: PrismaClient["$queryRaw"];
}

export interface PrismaRecurringProcessingClient {
  $queryRaw: PrismaClient["$queryRaw"];
  transaction?: Pick<PrismaClient["transaction"], "findMany">;
  recurringTransaction?: Pick<PrismaClient["recurringTransaction"], "updateMany">;
  $transaction<T>(fn: (tx: PrismaRecurringProcessingScope) => Promise<T>): Promise<T>;
}

interface RawDueRuleRow {
  id: string;
  user_id: string;
  next_run_date: Date | string;
}

export class PrismaRecurringProcessingRepository implements IRecurringProcessingRepository {
  constructor(private readonly prisma: PrismaRecurringProcessingClient) {}

  async findDueRuleBatch(params: {
    asOfDate: string;
    batchSize: number;
    cursor?: DueRecurringRuleCursor | undefined;
  }): Promise<DueRecurringRuleRef[]> {
    const cursorFilter = params.cursor
      ? Prisma.sql`AND ("next_run_date", "id") > (${params.cursor.nextRunDate}::date, ${params.cursor.id}::uuid)`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<RawDueRuleRow[]>(Prisma.sql`
      SELECT "id", "user_id", "next_run_date"
      FROM "recurring_transactions"
      WHERE "status" = 'ACTIVE'::"RecurringTransactionStatus"
        AND "deleted_at" IS NULL
        AND "next_run_date" <= ${params.asOfDate}::date
        ${cursorFilter}
      ORDER BY "next_run_date" ASC, "id" ASC
      LIMIT ${params.batchSize}
    `);

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      nextRunDate:
        row.next_run_date instanceof Date
          ? formatUtcCivilDateKey(row.next_run_date)
          : String(row.next_run_date).trim().slice(0, 10),
    }));
  }

  async processSingleRule(params: {
    recurringId: string;
    asOfDate: string;
    maxOccurrences: number;
    now: Date;
  }): Promise<ProcessSingleRuleResult> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "id"
        FROM "recurring_transactions"
        WHERE "id" = ${params.recurringId}::uuid
          AND "status" = 'ACTIVE'::"RecurringTransactionStatus"
          AND "deleted_at" IS NULL
        FOR UPDATE SKIP LOCKED
      `);

      if (locked.length === 0) {
        return emptyRuleResult("SKIPPED_LOCKED", params.recurringId);
      }

      const rule = await tx.recurringTransaction.findUnique({
        where: { id: params.recurringId },
        include: {
          user: { select: { status: true } },
          account: { select: { id: true, status: true } },
          destinationAccount: { select: { id: true, status: true } },
          category: { select: { id: true, status: true } },
        },
      });

      if (!rule || rule.deletedAt !== null || rule.status !== "ACTIVE") {
        return emptyRuleResult("NOT_FOUND", params.recurringId);
      }

      const baseResult = {
        recurringId: rule.id,
        userId: rule.userId,
        recurringName: rule.name,
        type: rule.type as TransactionType,
        amount: decimalToNumber(rule.amount),
      };

      if (rule.user.status !== "ACTIVE") {
        return {
          ...emptyRuleResult("SKIPPED_INACTIVE_USER", rule.id),
          ...baseResult,
        };
      }

      if (!rule.accountId || !rule.account) {
        return {
          ...emptyRuleResult("SKIPPED_MISSING_ACCOUNT", rule.id),
          ...baseResult,
        };
      }

      if (rule.account.status !== "ACTIVE") {
        return {
          ...emptyRuleResult("SKIPPED_INACTIVE_ACCOUNT", rule.id),
          ...baseResult,
        };
      }

      if (rule.type === TransactionType.TRANSFER) {
        if (!rule.destinationAccountId || !rule.destinationAccount) {
          return {
            ...emptyRuleResult("SKIPPED_MISSING_ACCOUNT", rule.id),
            ...baseResult,
          };
        }
        if (rule.destinationAccount.status !== "ACTIVE") {
          return {
            ...emptyRuleResult("SKIPPED_INACTIVE_ACCOUNT", rule.id),
            ...baseResult,
          };
        }
      }

      const startDateKey = formatUtcCivilDateKey(rule.startDate);
      const endDateKey = rule.endDate ? formatUtcCivilDateKey(rule.endDate) : null;
      let currentNextRunDate = formatUtcCivilDateKey(rule.nextRunDate);

      if (currentNextRunDate > params.asOfDate) {
        return {
          ...emptyRuleResult("NOT_DUE", rule.id),
          ...baseResult,
        };
      }

      const effectiveCategoryId =
        rule.category && rule.category.status === "ACTIVE" ? rule.category.id : null;
      const occurrenceDatesGenerated: string[] = [];
      let lastTransactionId: string | null = null;
      let sawDuplicate = false;
      let closedAfterRun = false;

      for (let count = 0; count < params.maxOccurrences; count += 1) {
        if (currentNextRunDate > params.asOfDate) {
          break;
        }
        if (endDateKey !== null && currentNextRunDate > endDateKey) {
          closedAfterRun = true;
          break;
        }

        const occurrenceUtcDate = civilDateKeyToUtcDate(currentNextRunDate);
        // Consulta prévia evita P2002 dentro da transação (que abortaria a transação no PostgreSQL).
        const existingTx = await tx.transaction.findFirst({
          where: {
            recurringTransactionId: rule.id,
            recurrenceOccurrenceDate: occurrenceUtcDate,
          },
          select: { id: true },
        });

        if (existingTx) {
          sawDuplicate = true;
        } else {
          const createdId = randomUUID();
          await tx.transaction.create({
            data: {
              id: createdId,
              userId: rule.userId,
              accountId: rule.accountId,
              destinationAccountId:
                rule.type === TransactionType.TRANSFER ? rule.destinationAccountId : null,
              categoryId: effectiveCategoryId,
              recurringTransactionId: rule.id,
              recurrenceOccurrenceDate: occurrenceUtcDate,
              description: rule.name,
              amount: decimalToNumber(rule.amount).toFixed(2),
              type: PrismaTransactionType[rule.type as TransactionType],
              status: PrismaTransactionStatus.PENDING,
              transactionDate: occurrenceUtcDate,
              notes: rule.description,
              confirmedAt: null,
              createdAt: params.now,
              updatedAt: params.now,
              deletedAt: null,
            },
          });
          occurrenceDatesGenerated.push(currentNextRunDate);
          lastTransactionId = createdId;
        }

        const candidateNext = computeNextOccurrenceDate({
          frequency: rule.frequency as RecurringFrequency,
          interval: rule.interval,
          startDate: startDateKey,
          currentOccurrenceDate: currentNextRunDate,
        });

        if (endDateKey !== null && candidateNext > endDateKey) {
          closedAfterRun = true;
          break;
        }

        currentNextRunDate = candidateNext;
      }

      if (occurrenceDatesGenerated.length > 0 || sawDuplicate || closedAfterRun) {
        await tx.recurringTransaction.update({
          where: { id: rule.id },
          data: {
            nextRunDate: civilDateKeyToUtcDate(currentNextRunDate),
            status: closedAfterRun
              ? PrismaRecurringTransactionStatus.CLOSED
              : PrismaRecurringTransactionStatus.ACTIVE,
            lastProcessedAt: params.now,
            consecutiveFailures: 0,
            lastErrorAt: null,
            lastErrorMessage: null,
            updatedAt: params.now,
          },
        });
      }

      return {
        ...baseResult,
        status:
          occurrenceDatesGenerated.length > 0
            ? "PROCESSED"
            : sawDuplicate
              ? "SKIPPED_DUPLICATE"
              : closedAfterRun
                ? "PROCESSED"
                : "NOT_DUE",
        occurrenceDatesGenerated,
        lastOccurrenceDate:
          occurrenceDatesGenerated.length > 0
            ? occurrenceDatesGenerated[occurrenceDatesGenerated.length - 1]!
            : null,
        closedAfterRun,
        categoryIdUsed: effectiveCategoryId,
        lastTransactionId,
      };
    });
  }

  async processRuleNow(params: {
    recurringId: string;
    userId: string;
    todayDate: string;
    now: Date;
  }): Promise<ProcessRuleNowResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT "id"
          FROM "recurring_transactions"
          WHERE "id" = ${params.recurringId}::uuid
            AND "user_id" = ${params.userId}::uuid
            AND "deleted_at" IS NULL
          FOR UPDATE
        `);

        if (locked.length === 0) {
          throw recurringNotFoundError();
        }

        const rule = await tx.recurringTransaction.findFirst({
          where: {
            id: params.recurringId,
            userId: params.userId,
            deletedAt: null,
          },
          include: {
            account: { select: { id: true, status: true } },
            destinationAccount: { select: { id: true, status: true } },
            category: { select: { id: true, status: true } },
          },
        });

        if (!rule) {
          throw recurringNotFoundError();
        }

        if (rule.status === "CLOSED") {
          throw conflictError("Recorrências encerradas não podem ser processadas novamente.");
        }
        if (rule.status !== "ACTIVE") {
          throw conflictError("Reative a recorrência antes de processar manualmente.");
        }
        if (!rule.accountId || !rule.account) {
          throw conflictError("Vincule uma conta ativa antes de processar esta recorrência.");
        }
        if (rule.account.status !== "ACTIVE") {
          throw conflictError("A conta vinculada à recorrência está inativa.");
        }
        if (rule.type === TransactionType.TRANSFER) {
          if (!rule.destinationAccountId || !rule.destinationAccount) {
            throw conflictError(
              "Vincule uma conta de destino ativa antes de processar esta transferência recorrente.",
            );
          }
          if (rule.destinationAccount.status !== "ACTIVE") {
            throw conflictError("A conta de destino vinculada à recorrência está inativa.");
          }
        }

        // Se já houver uma transação PENDING não excluída desta recorrência (ex.: gerada na criação ou no cron),
        // confirma essa ocorrência pendente em vez de criar uma nova transação duplicada na mesma data.
        const existingPendingTx = await tx.transaction.findFirst({
          where: {
            recurringTransactionId: rule.id,
            userId: params.userId,
            status: PrismaTransactionStatus.PENDING,
            deletedAt: null,
          },
          include: {
            account: { select: { id: true, status: true } },
            destinationAccount: { select: { id: true, status: true } },
          },
          orderBy: [
            { recurrenceOccurrenceDate: "asc" },
            { transactionDate: "asc" },
            { createdAt: "asc" },
          ],
        });

        if (existingPendingTx) {
          if (!existingPendingTx.account || existingPendingTx.account.status !== "ACTIVE") {
            throw conflictError("A conta vinculada à ocorrência pendente está inativa.");
          }

          const pendingAmountNumber = decimalToNumber(existingPendingTx.amount);
          const pendingAmountFixed = pendingAmountNumber.toFixed(2);
          const pendingType = existingPendingTx.type as TransactionType;

          if (pendingType === TransactionType.TRANSFER) {
            if (
              !existingPendingTx.destinationAccountId ||
              !existingPendingTx.destinationAccount ||
              existingPendingTx.destinationAccount.status !== "ACTIVE"
            ) {
              throw conflictError("A conta de destino vinculada à ocorrência pendente está inativa.");
            }
          }

          const confirmedTxRecord = await tx.transaction.update({
            where: { id: existingPendingTx.id },
            data: {
              status: PrismaTransactionStatus.CONFIRMED,
              confirmedAt: params.now,
              transactionDate: civilDateKeyToUtcDate(params.todayDate),
              updatedAt: params.now,
            },
          });

          if (
            pendingType === TransactionType.TRANSFER &&
            existingPendingTx.destinationAccountId
          ) {
            await applyDualAccountTransferBalances(tx, {
              userId: params.userId,
              originAccountId: existingPendingTx.accountId,
              destinationAccountId: existingPendingTx.destinationAccountId,
              amount: pendingAmountNumber,
              direction: "apply",
              updatedAt: params.now,
              requireActiveAccounts: true,
              inactiveAccountMessage:
                "Uma das contas vinculadas à ocorrência pendente está inativa.",
            });
          } else {
            await tx.account.update({
              where: {
                id: existingPendingTx.accountId,
                userId: params.userId,
                status: PrismaAccountStatus.ACTIVE,
              },
              data: {
                currentBalance:
                  pendingType === TransactionType.INCOME
                    ? { increment: pendingAmountFixed }
                    : { decrement: pendingAmountFixed },
                updatedAt: params.now,
              },
            });
          }

          const resolvedOccurrenceDate = formatUtcCivilDateKey(
            existingPendingTx.recurrenceOccurrenceDate ?? existingPendingTx.transactionDate,
          );

          return {
            recurringTransaction: RecurringTransactionMapper.toEntity(
              rule as RecurringTransactionRecord,
            ),
            transaction: TransactionMapper.toEntity(confirmedTxRecord as TransactionRecord),
            usedCategoryId: confirmedTxRecord.categoryId,
            processedOccurrenceDate: resolvedOccurrenceDate,
          };
        }

        const occurrenceDateKey = formatUtcCivilDateKey(rule.nextRunDate);
        const occurrenceUtcDate = civilDateKeyToUtcDate(occurrenceDateKey);

        const existingTx = await tx.transaction.findFirst({
          where: {
            recurringTransactionId: rule.id,
            recurrenceOccurrenceDate: occurrenceUtcDate,
          },
          select: { id: true },
        });

        if (existingTx) {
          throw conflictError("A ocorrência atual desta recorrência já foi gerada.");
        }

        const effectiveCategoryId =
          rule.category && rule.category.status === "ACTIVE" ? rule.category.id : null;
        const amountNumber = decimalToNumber(rule.amount);
        const amountFixed = amountNumber.toFixed(2);
        const transactionType = rule.type as TransactionType;

        const createdTxRecord = await tx.transaction.create({
          data: {
            id: randomUUID(),
            userId: params.userId,
            accountId: rule.accountId,
            destinationAccountId:
              transactionType === TransactionType.TRANSFER ? rule.destinationAccountId : null,
            categoryId: effectiveCategoryId,
            recurringTransactionId: rule.id,
            recurrenceOccurrenceDate: occurrenceUtcDate,
            description: rule.name,
            amount: amountFixed,
            type: PrismaTransactionType[transactionType],
            status: PrismaTransactionStatus.CONFIRMED,
            transactionDate: civilDateKeyToUtcDate(params.todayDate),
            notes: rule.description,
            confirmedAt: params.now,
            createdAt: params.now,
            updatedAt: params.now,
            deletedAt: null,
          },
        });

        if (transactionType === TransactionType.TRANSFER && rule.destinationAccountId) {
          await applyDualAccountTransferBalances(tx, {
            userId: params.userId,
            originAccountId: rule.accountId,
            destinationAccountId: rule.destinationAccountId,
            amount: amountNumber,
            direction: "apply",
            updatedAt: params.now,
            requireActiveAccounts: true,
            inactiveAccountMessage: "Uma das contas vinculadas à recorrência está inativa.",
          });
        } else {
          await tx.account.update({
            where: {
              id: rule.accountId,
              userId: params.userId,
              status: PrismaAccountStatus.ACTIVE,
            },
            data: {
              currentBalance:
                transactionType === TransactionType.INCOME
                  ? { increment: amountFixed }
                  : { decrement: amountFixed },
              updatedAt: params.now,
            },
          });
        }

        const startDateKey = formatUtcCivilDateKey(rule.startDate);
        const endDateKey = rule.endDate ? formatUtcCivilDateKey(rule.endDate) : null;
        const candidateNext = computeNextOccurrenceDate({
          frequency: rule.frequency as RecurringFrequency,
          interval: rule.interval,
          startDate: startDateKey,
          currentOccurrenceDate: occurrenceDateKey,
        });
        const closedAfterRun = endDateKey !== null && candidateNext > endDateKey;

        const updatedRuleRecord = await tx.recurringTransaction.update({
          where: { id: rule.id },
          data: {
            nextRunDate: closedAfterRun ? rule.nextRunDate : civilDateKeyToUtcDate(candidateNext),
            status: closedAfterRun
              ? PrismaRecurringTransactionStatus.CLOSED
              : PrismaRecurringTransactionStatus.ACTIVE,
            lastProcessedAt: params.now,
            consecutiveFailures: 0,
            lastErrorAt: null,
            lastErrorMessage: null,
            updatedAt: params.now,
          },
        });

        return {
          recurringTransaction: RecurringTransactionMapper.toEntity(
            updatedRuleRecord as RecurringTransactionRecord,
          ),
          transaction: TransactionMapper.toEntity(createdTxRecord as TransactionRecord),
          usedCategoryId: effectiveCategoryId,
          processedOccurrenceDate: occurrenceDateKey,
        };
      });
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw conflictError("A ocorrência atual desta recorrência já foi gerada.");
      }
      throw error;
    }
  }

  async findPendingOccurrenceDatesByRuleIds(
    userId: string,
    recurringIds: string[],
  ): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    if (!this.prisma.transaction || recurringIds.length === 0) {
      return result;
    }

    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        recurringTransactionId: { in: recurringIds },
        status: PrismaTransactionStatus.PENDING,
        deletedAt: null,
      },
      select: {
        recurringTransactionId: true,
        recurrenceOccurrenceDate: true,
        transactionDate: true,
      },
      orderBy: [
        { recurrenceOccurrenceDate: "asc" },
        { transactionDate: "asc" },
        { createdAt: "asc" },
      ],
    });

    for (const row of rows) {
      if (!row.recurringTransactionId || result.has(row.recurringTransactionId)) {
        continue;
      }
      const dateSource = row.recurrenceOccurrenceDate ?? row.transactionDate;
      result.set(row.recurringTransactionId, formatUtcCivilDateKey(dateSource));
    }

    return result;
  }

  async recordRuleFailure(params: {
    recurringId: string;
    errorMessage: string;
    at: Date;
  }): Promise<void> {
    if (!this.prisma.recurringTransaction) {
      return;
    }

    await this.prisma.recurringTransaction.updateMany({
      where: {
        id: params.recurringId,
        deletedAt: null,
      },
      data: {
        consecutiveFailures: { increment: 1 },
        lastErrorAt: params.at,
        lastErrorMessage: sanitizeOperationalErrorMessage(params.errorMessage),
        updatedAt: params.at,
      },
    });
  }
}

function emptyRuleResult(
  status: ProcessSingleRuleResult["status"],
  recurringId: string,
): ProcessSingleRuleResult {
  return {
    status,
    recurringId,
    userId: "",
    recurringName: "",
    type: TransactionType.EXPENSE,
    amount: 0,
    occurrenceDatesGenerated: [],
    lastOccurrenceDate: null,
    closedAfterRun: false,
    categoryIdUsed: null,
    lastTransactionId: null,
  };
}

function recurringNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: ErrorCode.NOT_FOUND,
    message: "Recorrência não encontrada.",
  });
}

function conflictError(message: string): AppError {
  return new AppError({
    status: 409,
    code: ErrorCode.CONFLICT,
    message,
  });
}
