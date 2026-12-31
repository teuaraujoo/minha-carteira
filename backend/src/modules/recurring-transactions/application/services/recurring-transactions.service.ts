import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import { AccountStatus } from "../../../accounts/domain/enums/account.enums.js";
import type { AccountsService } from "../../../accounts/application/services/accounts.service.js";
import { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { CategoriesService } from "../../../categories/application/services/categories.service.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import { TransactionMapper } from "../../../transactions/application/mappers/transaction.mapper.js";
import { RecurringTransaction } from "../../domain/entities/recurring-transaction.entity.js";
import {
  RecurringTransactionSortBy,
  RecurringTransactionStatus,
  RecurringTransactionStatusFilter,
  SortOrder,
  TransactionType,
} from "../../domain/enums/recurring-transaction.enums.js";
import type { IRecurringProcessingRepository } from "../../domain/interfaces/recurring-processing.interfaces.js";
import type { IRecurringTransactionRepository } from "../../domain/interfaces/recurring-transaction-repository.interface.js";
import type { RecurringTransactionPaginationQuery } from "../../domain/interfaces/recurring-transaction.interfaces.js";
import {
  civilDateKeyToUtcDate,
  getSaoPauloCivilDateKey,
} from "../../domain/services/recurrence-schedule.calculator.js";
import type {
  ChangeRecurringTransactionStatusInputDto,
  CreateRecurringTransactionDto,
  DeleteRecurringTransactionInputDto,
  GetRecurringTransactionByIdInputDto,
  ListRecurringTransactionsQueryDto,
  PaginatedRecurringTransactionsResponseDto,
  ProcessRecurringTransactionNowInputDto,
  ProcessRecurringTransactionNowResponseDto,
  RecurringTransactionResponseDto,
  UpdateRecurringTransactionDto,
} from "../dto/recurring-transaction.dto.js";
import { RecurringTransactionMapper } from "../mappers/recurring-transaction.mapper.js";
import { MAX_OCCURRENCES_PER_RULE_PER_RUN } from "./process-due-recurring-transactions.service.js";

export class RecurringTransactionsService {
  constructor(
    private readonly recurringTransactionRepository: IRecurringTransactionRepository,
    private readonly accountsService: AccountsService,
    private readonly categoriesService: CategoriesService,
    private readonly logger: AppLogger,
    private readonly processingRepository?: IRecurringProcessingRepository,
    private readonly notificationsService?: NotificationsService,
  ) {}

  /** Cria uma regra de transação recorrente validando conta(s) ativa(s) e categoria acessível ativa. */
  async createRecurringTransaction(
    input: CreateRecurringTransactionDto,
  ): Promise<RecurringTransactionResponseDto> {
    let resolvedCategoryId = input.categoryId;
    if (
      input.type === TransactionType.TRANSFER &&
      resolvedCategoryId === undefined &&
      typeof this.categoriesService.findDefaultActiveCategoryByName === "function"
    ) {
      const defaultTransferCategory = await this.categoriesService.findDefaultActiveCategoryByName(
        "Transferências",
      );
      if (defaultTransferCategory) {
        resolvedCategoryId = defaultTransferCategory.id;
      }
    }

    const recurring = createDomainRecurringTransaction({
      ...input,
      ...(resolvedCategoryId !== undefined ? { categoryId: resolvedCategoryId } : {}),
    });

    await this.assertActiveOwnedAccount(input.userId, input.accountId);
    if (recurring.type === TransactionType.TRANSFER && recurring.destinationAccountId !== null) {
      await this.assertActiveOwnedAccount(
        input.userId,
        recurring.destinationAccountId,
        "A conta de destino selecionada está inativa e não aceita vínculos de recorrência.",
      );
    }
    if (recurring.categoryId !== null) {
      await this.assertActiveAccessibleCategory(input.userId, recurring.categoryId);
    }

    const created = await this.recurringTransactionRepository.create(recurring);
    this.logger.info({
      event: "recurring_transactions.created",
      module: "recurring-transactions",
      message: "Recorrência financeira cadastrada.",
      context: {
        userId: input.userId,
        recurringTransactionId: created.id,
        ...(created.accountId ? { accountId: created.accountId } : {}),
        ...(created.categoryId ? { categoryId: created.categoryId } : {}),
        operation: "createRecurringTransaction",
      },
    });

    const now = new Date();
    const todayDate = getSaoPauloCivilDateKey(now);
    if (this.processingRepository && created.nextRunDate <= todayDate) {
      try {
        const outcome = await this.processingRepository.processSingleRule({
          recurringId: created.id,
          asOfDate: todayDate,
          maxOccurrences: MAX_OCCURRENCES_PER_RULE_PER_RUN,
          now,
        });
        if (outcome.occurrenceDatesGenerated.length > 0 && this.notificationsService) {
          await this.notificationsService.notifyRecurringTransactionGenerated({
            userId: input.userId,
            recurringTransactionId: created.id,
            recurringName: created.name,
            occurrenceDate:
              outcome.lastOccurrenceDate ??
              outcome.occurrenceDatesGenerated[outcome.occurrenceDatesGenerated.length - 1]!,
            count: outcome.occurrenceDatesGenerated.length,
            totalAmount: Number((outcome.amount * outcome.occurrenceDatesGenerated.length).toFixed(2)),
            type: outcome.type,
          });
        }
        const refreshed = await this.recurringTransactionRepository.findByIdAndUserId(
          created.id,
          input.userId,
        );
        const finalEntity = refreshed ?? created;
        const pendingDate = await this.resolvePendingOccurrenceDate(input.userId, finalEntity.id);
        return RecurringTransactionMapper.toDto(finalEntity, pendingDate);
      } catch (error) {
        this.logger.warn({
          event: "recurring_transactions.rule.failed",
          module: "recurring-transactions",
          message: "Falha best-effort ao processar imediatamente a recorrência recém-criada.",
          context: {
            userId: input.userId,
            recurringTransactionId: created.id,
            operation: "createRecurringTransactionImmediateProcess",
          },
          error,
        });
      }
    }

    return RecurringTransactionMapper.toDto(created);
  }

  /** Lista regras recorrentes não excluídas com filtros, ordenação, paginação global e resumo. */
  async listRecurringTransactions(
    input: ListRecurringTransactionsQueryDto,
  ): Promise<PaginatedRecurringTransactionsResponseDto> {
    const trimmedSearch = input.search?.trim();
    const normalizedStatus =
      input.status === undefined || input.status === RecurringTransactionStatusFilter.ALL
        ? undefined
        : input.status;

    const query: RecurringTransactionPaginationQuery = {
      userId: input.userId,
      page: input.page,
      pageSize: input.pageSize,
      offset: input.offset,
      sortBy: input.sortBy ?? RecurringTransactionSortBy.NEXT_RUN_DATE,
      sortOrder: input.sortOrder ?? SortOrder.ASC,
      ...(normalizedStatus !== undefined ? { status: normalizedStatus } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
      ...(trimmedSearch ? { search: trimmedSearch } : {}),
    };

    const result = await this.recurringTransactionRepository.findManyByUserId(query);
    const pagination = createPaginationMeta(
      { page: input.page, pageSize: input.pageSize, offset: input.offset },
      result.total,
    );
    const pendingDatesByRuleId = await this.resolvePendingOccurrenceDatesMap(
      input.userId,
      result.items.map((item) => item.id),
    );

    return {
      items: result.items.map((item) =>
        RecurringTransactionMapper.toDto(item, pendingDatesByRuleId.get(item.id) ?? null),
      ),
      meta: {
        ...pagination,
        ...result.summary,
      },
    };
  }

  /** Detalha uma regra recorrente pertencente ao usuário autenticado. */
  async getRecurringTransactionById(
    input: GetRecurringTransactionByIdInputDto,
  ): Promise<RecurringTransactionResponseDto> {
    const recurring = await this.findOwnedOrThrow(input.recurringId, input.userId);
    const pendingDate = await this.resolvePendingOccurrenceDate(input.userId, recurring.id);
    return RecurringTransactionMapper.toDto(recurring, pendingDate);
  }

  /** Atualiza os dados de uma regra recorrente não excluída, revalidando vínculos quando alterados. */
  async updateRecurringTransaction(
    input: UpdateRecurringTransactionDto,
  ): Promise<RecurringTransactionResponseDto> {
    const hasAtLeastOneField =
      input.accountId !== undefined ||
      input.destinationAccountId !== undefined ||
      input.categoryId !== undefined ||
      input.name !== undefined ||
      input.description !== undefined ||
      input.amount !== undefined ||
      input.type !== undefined ||
      input.frequency !== undefined ||
      input.interval !== undefined ||
      input.startDate !== undefined ||
      input.endDate !== undefined ||
      input.nextRunDate !== undefined;

    if (!hasAtLeastOneField) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Informe ao menos um campo para atualizar a recorrência.",
      });
    }

    const recurring = await this.findOwnedOrThrow(input.recurringId, input.userId);
    if (recurring.status === RecurringTransactionStatus.CLOSED) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Uma recorrência encerrada não pode ser editada.",
      });
    }
    const previousAccountId = recurring.accountId;
    const previousDestinationAccountId = recurring.destinationAccountId;
    const previousCategoryId = recurring.categoryId;

    // Revalida vínculos alterados antes de mutar a entidade em memória.
    if (input.accountId !== undefined && input.accountId !== previousAccountId) {
      await this.assertActiveOwnedAccount(input.userId, input.accountId);
    }
    if (
      input.destinationAccountId !== undefined &&
      input.destinationAccountId !== null &&
      input.destinationAccountId !== previousDestinationAccountId
    ) {
      await this.assertActiveOwnedAccount(
        input.userId,
        input.destinationAccountId,
        "A conta de destino selecionada está inativa e não aceita vínculos de recorrência.",
      );
    }
    if (
      input.categoryId !== undefined &&
      input.categoryId !== null &&
      input.categoryId !== previousCategoryId
    ) {
      await this.assertActiveAccessibleCategory(input.userId, input.categoryId);
    }

    try {
      recurring.updateDetails({
        ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
        ...(input.destinationAccountId !== undefined
          ? { destinationAccountId: input.destinationAccountId }
          : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.amount !== undefined ? { amount: input.amount } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
        ...(input.interval !== undefined ? { interval: input.interval } : {}),
        ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
        ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
        ...(input.nextRunDate !== undefined ? { nextRunDate: input.nextRunDate } : {}),
      });
    } catch (error) {
      throw mapRecurringDomainError(error);
    }

    const updated = await this.recurringTransactionRepository.update(recurring);
    this.logger.info({
      event: "recurring_transactions.updated",
      module: "recurring-transactions",
      message: "Recorrência financeira atualizada.",
      context: {
        userId: input.userId,
        recurringTransactionId: updated.id,
        ...(updated.accountId ? { accountId: updated.accountId } : {}),
        ...(updated.categoryId ? { categoryId: updated.categoryId } : {}),
        operation: "updateRecurringTransaction",
      },
    });

    return RecurringTransactionMapper.toDto(updated);
  }

  /** Desativa uma recorrência ativa preservando o histórico. */
  async deactivateRecurringTransaction(
    input: ChangeRecurringTransactionStatusInputDto,
  ): Promise<RecurringTransactionResponseDto> {
    const recurring = await this.findOwnedOrThrow(input.recurringId, input.userId);

    try {
      recurring.deactivate();
    } catch (error) {
      throw mapStatusTransitionConflictError(error);
    }

    const updated = await this.recurringTransactionRepository.update(recurring);
    this.logger.info({
      event: "recurring_transactions.deactivated",
      module: "recurring-transactions",
      message: "Recorrência financeira desativada.",
      context: {
        userId: input.userId,
        recurringTransactionId: updated.id,
        operation: "deactivateRecurringTransaction",
      },
    });

    return RecurringTransactionMapper.toDto(updated);
  }

  /** Reativa uma recorrência previamente desativada validando conta e categoria ativas. */
  async reactivateRecurringTransaction(
    input: ChangeRecurringTransactionStatusInputDto,
  ): Promise<RecurringTransactionResponseDto> {
    const recurring = await this.findOwnedOrThrow(input.recurringId, input.userId);

    if (recurring.deletedAt !== null) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Uma recorrência excluída não pode ser reativada.",
      });
    }
    if (recurring.status === RecurringTransactionStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Esta recorrência já está ativa.",
      });
    }
    if (recurring.accountId === null) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Vincule uma conta ativa antes de reativar esta recorrência.",
      });
    }
    if (recurring.type === TransactionType.TRANSFER && recurring.destinationAccountId === null) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Vincule uma conta de destino ativa antes de reativar esta transferência recorrente.",
      });
    }

    await this.assertActiveOwnedAccount(input.userId, recurring.accountId);
    if (recurring.type === TransactionType.TRANSFER && recurring.destinationAccountId !== null) {
      await this.assertActiveOwnedAccount(
        input.userId,
        recurring.destinationAccountId,
        "A conta de destino selecionada está inativa e não aceita vínculos de recorrência.",
      );
    }
    if (recurring.categoryId !== null) {
      await this.assertActiveAccessibleCategory(input.userId, recurring.categoryId);
    }

    try {
      recurring.reactivate();
    } catch (error) {
      throw mapStatusTransitionConflictError(error);
    }

    const updated = await this.recurringTransactionRepository.update(recurring);
    this.logger.info({
      event: "recurring_transactions.reactivated",
      module: "recurring-transactions",
      message: "Recorrência financeira reativada.",
      context: {
        userId: input.userId,
        recurringTransactionId: updated.id,
        operation: "reactivateRecurringTransaction",
      },
    });

    return RecurringTransactionMapper.toDto(updated);
  }

  /** Processa manualmente a próxima ocorrência ativa gerando transação já confirmada. */
  async processNow(
    input: ProcessRecurringTransactionNowInputDto,
  ): Promise<ProcessRecurringTransactionNowResponseDto> {
    if (!this.processingRepository) {
      throw new AppError({
        status: 500,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Serviço de processamento de recorrências indisponível.",
      });
    }

    const now = new Date();
    const todayDate = getSaoPauloCivilDateKey(now);
    const result = await this.processingRepository.processRuleNow({
      recurringId: input.recurringId,
      userId: input.userId,
      todayDate,
      now,
    });

    if (
      result.transaction.type === TransactionType.EXPENSE &&
      result.usedCategoryId !== null &&
      this.notificationsService
    ) {
      try {
        await this.notificationsService.checkBudgetThresholdsForExpense({
          userId: input.userId,
          categoryId: result.usedCategoryId,
          transactionDate: civilDateKeyToUtcDate(todayDate),
        });
      } catch (error) {
        this.logger.warn({
          event: "notifications.emit-failed",
          module: "notifications",
          message: "Falha best-effort ao verificar alertas de orçamento após processamento manual.",
          context: {
            userId: input.userId,
            recurringTransactionId: input.recurringId,
            operation: "processNow",
          },
          error,
        });
      }
    }

    this.logger.info({
      event: "recurring_transactions.processed_now",
      module: "recurring-transactions",
      message: "Ocorrência recorrente processada manualmente.",
      context: {
        userId: input.userId,
        recurringTransactionId: result.recurringTransaction.id,
        transactionId: result.transaction.id,
        operation: "processNow",
      },
    });

    const pendingDate = await this.resolvePendingOccurrenceDate(
      input.userId,
      result.recurringTransaction.id,
    );

    return {
      recurringTransaction: RecurringTransactionMapper.toDto(
        result.recurringTransaction,
        pendingDate,
      ),
      transaction: TransactionMapper.toDto(result.transaction),
    };
  }

  /** Executa exclusão lógica da regra recorrente mantendo rastreabilidade histórica. */
  async deleteRecurringTransaction(
    input: DeleteRecurringTransactionInputDto,
  ): Promise<void> {
    const recurring = await this.findOwnedOrThrow(input.recurringId, input.userId);

    try {
      recurring.softDelete();
    } catch (error) {
      throw mapStatusTransitionConflictError(error);
    }

    const deleted = await this.recurringTransactionRepository.softDelete(recurring);
    if (!deleted) {
      throw recurringTransactionNotFoundError();
    }

    this.logger.info({
      event: "recurring_transactions.deleted",
      module: "recurring-transactions",
      message: "Recorrência financeira excluída logicamente.",
      context: {
        userId: input.userId,
        recurringTransactionId: recurring.id,
        operation: "deleteRecurringTransaction",
      },
    });
  }

  private async resolvePendingOccurrenceDate(
    userId: string,
    recurringId: string,
  ): Promise<string | null> {
    const map = await this.resolvePendingOccurrenceDatesMap(userId, [recurringId]);
    return map.get(recurringId) ?? null;
  }

  private async resolvePendingOccurrenceDatesMap(
    userId: string,
    recurringIds: string[],
  ): Promise<Map<string, string>> {
    if (
      !this.processingRepository?.findPendingOccurrenceDatesByRuleIds ||
      recurringIds.length === 0
    ) {
      return new Map();
    }
    return this.processingRepository.findPendingOccurrenceDatesByRuleIds(userId, recurringIds);
  }

  private async findOwnedOrThrow(
    recurringId: string,
    userId: string,
  ): Promise<RecurringTransaction> {
    const recurring = await this.recurringTransactionRepository.findByIdAndUserId(
      recurringId,
      userId,
    );
    if (!recurring) {
      throw recurringTransactionNotFoundError();
    }
    return recurring;
  }

  private async assertActiveOwnedAccount(
    userId: string,
    accountId: string,
    inactiveMessage = "A conta selecionada está inativa e não aceita vínculos de recorrência.",
  ): Promise<void> {
    const account = await this.accountsService.getAccountById({ userId, accountId });
    if (account.status !== AccountStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: inactiveMessage,
      });
    }
  }

  private async assertActiveAccessibleCategory(
    userId: string,
    categoryId: string,
  ): Promise<void> {
    const category = await this.categoriesService.getCategoryById({ userId, categoryId });
    if (category.status !== CategoryStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "A categoria selecionada está inativa e não pode ser vinculada a recorrências.",
      });
    }
  }
}

function createDomainRecurringTransaction(
  input: CreateRecurringTransactionDto,
): RecurringTransaction {
  try {
    return RecurringTransaction.create({
      userId: input.userId,
      accountId: input.accountId,
      ...(input.destinationAccountId !== undefined
        ? { destinationAccountId: input.destinationAccountId }
        : {}),
      name: input.name,
      amount: input.amount,
      type: input.type,
      frequency: input.frequency,
      startDate: input.startDate,
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.interval !== undefined ? { interval: input.interval } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
    });
  } catch (error) {
    throw mapRecurringDomainError(error);
  }
}

function mapRecurringDomainError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof TypeError || error instanceof RangeError) {
    return new AppError({
      status: 400,
      code: ErrorCode.VALIDATION_ERROR,
      message: error.message,
      cause: error,
    });
  }
  throw error;
}

function mapStatusTransitionConflictError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof TypeError || error instanceof RangeError) {
    return new AppError({
      status: 409,
      code: ErrorCode.CONFLICT,
      message: error.message,
      cause: error,
    });
  }
  throw error;
}

function recurringTransactionNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: ErrorCode.NOT_FOUND,
    message: "Recorrência não encontrada.",
  });
}
