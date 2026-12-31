import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import { AccountStatus } from "../../../accounts/domain/enums/account.enums.js";
import type { AccountsService } from "../../../accounts/application/services/accounts.service.js";
import { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { CategoriesService } from "../../../categories/application/services/categories.service.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import {
  NotificationCategory,
  NotificationType,
} from "../../../notifications/domain/enums/notification.enums.js";
import { Transaction, validateTransactionDate } from "../../domain/entities/transaction.entity.js";
import {
  SortOrder,
  TransactionSortBy,
  TransactionStatus,
  TransactionType,
} from "../../domain/enums/transaction.enums.js";
import type { ITransactionRepository } from "../../domain/interfaces/transaction-repository.interface.js";
import type { TransactionPaginationQuery } from "../../domain/interfaces/transaction.interfaces.js";
import type {
  ConfirmTransactionInputDto,
  CreateTransactionDto,
  DeleteTransactionInputDto,
  GetTransactionByIdInputDto,
  GetTransactionDeletionImpactInputDto,
  ListTransactionsQueryDto,
  PaginatedTransactionsResponseDto,
  TransactionDeletionImpactDto,
  TransactionResponseDto,
} from "../dto/transaction.dto.js";
import { TransactionMapper } from "../mappers/transaction.mapper.js";

export class TransactionsService {
  constructor(
    private readonly transactionRepository: ITransactionRepository,
    private readonly accountsService: AccountsService,
    private readonly categoriesService: CategoriesService,
    private readonly logger: AppLogger,
    private readonly notificationsService?: NotificationsService,
  ) {}

  /** Cria uma receita, despesa ou transferência interna validando contas ativas e categoria opcional. */
  async createTransaction(input: CreateTransactionDto): Promise<TransactionResponseDto> {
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

    const transaction = createDomainTransaction({
      ...input,
      ...(resolvedCategoryId !== undefined ? { categoryId: resolvedCategoryId } : {}),
    });

    const account = await this.accountsService.getAccountById({
      userId: input.userId,
      accountId: transaction.accountId,
    });
    if (account.status !== AccountStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "A conta selecionada está inativa e não aceita novos lançamentos.",
      });
    }

    if (transaction.type === TransactionType.TRANSFER && transaction.destinationAccountId !== null) {
      const destinationAccount = await this.accountsService.getAccountById({
        userId: input.userId,
        accountId: transaction.destinationAccountId,
      });
      if (destinationAccount.status !== AccountStatus.ACTIVE) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "A conta de destino selecionada está inativa e não aceita novos lançamentos.",
        });
      }
    }

    if (transaction.categoryId !== null) {
      const category = await this.categoriesService.getCategoryById({
        userId: input.userId,
        categoryId: transaction.categoryId,
      });
      if (category.status !== CategoryStatus.ACTIVE) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "A categoria selecionada está inativa e não pode ser vinculada a novos lançamentos.",
        });
      }
    }

    const created = await this.transactionRepository.create(transaction);
    this.logger.info({
      event: "transactions.created",
      module: "transactions",
      message: "Transação financeira registrada.",
      context: {
        userId: input.userId,
        transactionId: created.id,
        accountId: created.accountId,
        ...(created.categoryId ? { categoryId: created.categoryId } : {}),
        operation: "createTransaction",
      },
    });

    if (
      this.notificationsService &&
      created.type === TransactionType.EXPENSE &&
      created.status === TransactionStatus.CONFIRMED &&
      created.categoryId !== null
    ) {
      await this.notificationsService.checkBudgetThresholdsForExpense({
        userId: input.userId,
        categoryId: created.categoryId,
        transactionDate: new Date(`${created.transactionDate}T12:00:00.000Z`),
      });
    }

    return TransactionMapper.toDto(created);
  }

  /** Lista transações não excluídas com filtros na URL, ordenação, paginação global e resumo consolidado. */
  async listTransactions(input: ListTransactionsQueryDto): Promise<PaginatedTransactionsResponseDto> {
    let normalizedDateFrom: string | undefined;
    let normalizedDateTo: string | undefined;

    try {
      if (input.dateFrom !== undefined) normalizedDateFrom = validateTransactionDate(input.dateFrom);
      if (input.dateTo !== undefined) normalizedDateTo = validateTransactionDate(input.dateTo);
    } catch (error) {
      throw mapTransactionDomainError(error);
    }

    if (normalizedDateFrom && normalizedDateTo && normalizedDateFrom > normalizedDateTo) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "A data inicial não pode ser posterior à data final.",
      });
    }

    const trimmedSearch = input.search?.trim();
    const query: TransactionPaginationQuery = {
      userId: input.userId,
      page: input.page,
      pageSize: input.pageSize,
      offset: input.offset,
      sortBy: input.sortBy ?? TransactionSortBy.TRANSACTION_DATE,
      sortOrder: input.sortOrder ?? SortOrder.DESC,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(normalizedDateFrom !== undefined ? { dateFrom: normalizedDateFrom } : {}),
      ...(normalizedDateTo !== undefined ? { dateTo: normalizedDateTo } : {}),
      ...(trimmedSearch ? { search: trimmedSearch } : {}),
    };

    const result = await this.transactionRepository.findManyByUserId(query);
    const pagination = createPaginationMeta(
      { page: input.page, pageSize: input.pageSize, offset: input.offset },
      result.total,
    );

    return {
      items: result.items.map(TransactionMapper.toDto),
      meta: {
        ...pagination,
        ...result.summary,
      },
    };
  }

  /** Detalha uma transação pertencente ao usuário autenticado. */
  async getTransactionById(input: GetTransactionByIdInputDto): Promise<TransactionResponseDto> {
    const transaction = await this.findOwnedOrThrow(input.transactionId, input.userId);
    return TransactionMapper.toDto(transaction);
  }

  /** Verifica vínculos de contribuição (meta/grupo) e se a exclusão é permitida para a transação. */
  async getDeletionImpact(
    input: GetTransactionDeletionImpactInputDto,
  ): Promise<TransactionDeletionImpactDto> {
    const impact = await this.transactionRepository.findDeletionImpact(
      input.transactionId,
      input.userId,
    );
    if (!impact) {
      throw transactionNotFoundError();
    }
    return impact;
  }

  /** Confirma uma transação pendente, validando sempre o status atual (e contas ativas em transferências). */
  async confirmTransaction(input: ConfirmTransactionInputDto): Promise<TransactionResponseDto> {
    const transaction = await this.findOwnedOrThrow(input.transactionId, input.userId);

    try {
      transaction.confirm();
    } catch (error) {
      throw mapConfirmationConflictError(error);
    }

    if (transaction.type === TransactionType.TRANSFER && transaction.destinationAccountId !== null) {
      const [originAccount, destinationAccount] = await Promise.all([
        this.accountsService.getAccountById({
          userId: input.userId,
          accountId: transaction.accountId,
        }),
        this.accountsService.getAccountById({
          userId: input.userId,
          accountId: transaction.destinationAccountId,
        }),
      ]);
      if (
        originAccount.status !== AccountStatus.ACTIVE ||
        destinationAccount.status !== AccountStatus.ACTIVE
      ) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Uma das contas vinculadas à transferência está inativa e não permite confirmação.",
        });
      }
    }

    const confirmed = await this.transactionRepository.confirm(transaction);
    this.logger.info({
      event: "transactions.confirmed",
      module: "transactions",
      message: "Transação pendente confirmada.",
      context: {
        userId: input.userId,
        transactionId: confirmed.id,
        accountId: confirmed.accountId,
        ...(confirmed.categoryId ? { categoryId: confirmed.categoryId } : {}),
        operation: "confirmTransaction",
      },
    });

    if (
      this.notificationsService &&
      confirmed.type === TransactionType.EXPENSE &&
      confirmed.categoryId !== null
    ) {
      await this.notificationsService.checkBudgetThresholdsForExpense({
        userId: input.userId,
        categoryId: confirmed.categoryId,
        transactionDate: new Date(`${confirmed.transactionDate}T12:00:00.000Z`),
      });
    }

    return TransactionMapper.toDto(confirmed);
  }

  /** Realiza exclusão lógica da transação e estorna o impacto no saldo se ela estava confirmada. */
  async deleteTransaction(input: DeleteTransactionInputDto): Promise<void> {
    const transaction = await this.findOwnedOrThrow(input.transactionId, input.userId);

    try {
      transaction.softDelete();
    } catch (error) {
      throw mapConfirmationConflictError(error);
    }

    let deletionImpact: TransactionDeletionImpactDto | null = null;
    if (this.notificationsService) {
      try {
        deletionImpact = await this.transactionRepository.findDeletionImpact(
          input.transactionId,
          input.userId,
        );
      } catch {
        deletionImpact = null;
      }
    }

    const deleted = await this.transactionRepository.softDelete(transaction);
    if (!deleted) {
      throw transactionNotFoundError();
    }

    if (
      this.notificationsService &&
      deletionImpact?.hasLinkedContribution &&
      deletionImpact.linkedContribution &&
      !deletionImpact.linkedContribution.alreadyReversed
    ) {
      const linked = deletionImpact.linkedContribution;
      const formattedAmount = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(linked.amount);
      const targetLabel = linked.targetType === "GOAL" ? "da meta" : "do grupo";
      const targetUrl =
        linked.targetType === "GOAL"
          ? `/goals/${linked.targetId}`
          : `/groups/${linked.targetId}`;

      await this.notificationsService.emit({
        userId: input.userId,
        category: NotificationCategory.GOALS_GROUPS,
        type: NotificationType.CONTRIBUTION_REVERSED,
        title: "Contribuição estornada",
        message: `A exclusão da transação estornou ${formattedAmount} ${targetLabel} "${linked.targetName}".`,
        actionUrl: targetUrl,
        metadata: {
          transactionId: transaction.id,
          targetType: linked.targetType,
          targetId: linked.targetId,
          amount: linked.amount,
        },
      });
    }

    this.logger.info({
      event: "transactions.deleted",
      module: "transactions",
      message: "Transação excluída logicamente.",
      context: {
        userId: input.userId,
        transactionId: transaction.id,
        accountId: transaction.accountId,
        ...(transaction.categoryId ? { categoryId: transaction.categoryId } : {}),
        operation: "deleteTransaction",
      },
    });
  }

  private async findOwnedOrThrow(transactionId: string, userId: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findByIdAndUserId(transactionId, userId);
    if (!transaction) {
      throw transactionNotFoundError();
    }
    return transaction;
  }
}

function createDomainTransaction(input: CreateTransactionDto): Transaction {
  try {
    return Transaction.create({
      userId: input.userId,
      accountId: input.accountId,
      ...(input.destinationAccountId !== undefined
        ? { destinationAccountId: input.destinationAccountId }
        : {}),
      description: input.description,
      amount: input.amount,
      type: input.type,
      transactionDate: input.transactionDate,
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    });
  } catch (error) {
    throw mapTransactionDomainError(error);
  }
}

function mapTransactionDomainError(error: unknown): AppError {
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

function mapConfirmationConflictError(error: unknown): AppError {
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

function transactionNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: ErrorCode.NOT_FOUND,
    message: "Transação não encontrada.",
  });
}
