import type { Prisma, PrismaClient } from "../../../../../generated/prisma/client.js";
import {
  RecurringFrequency as PrismaRecurringFrequency,
  RecurringTransactionStatus as PrismaRecurringTransactionStatus,
  TransactionType as PrismaTransactionType,
} from "../../../../../generated/prisma/enums.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import {
  decimalToNumber,
  RecurringTransactionMapper,
  type RecurringTransactionRecord,
} from "../../application/mappers/recurring-transaction.mapper.js";
import { RecurringTransaction } from "../../domain/entities/recurring-transaction.entity.js";
import { RecurringTransactionSortBy } from "../../domain/enums/recurring-transaction.enums.js";
import type { IRecurringTransactionRepository } from "../../domain/interfaces/recurring-transaction-repository.interface.js";
import type {
  PaginatedRecurringTransactionsResult,
  RecurringTransactionPaginationQuery,
} from "../../domain/interfaces/recurring-transaction.interfaces.js";

export interface PrismaRecurringTransactionClient {
  recurringTransaction: Pick<
    PrismaClient["recurringTransaction"],
    | "create"
    | "findFirst"
    | "findMany"
    | "count"
    | "aggregate"
    | "updateMany"
    | "findUniqueOrThrow"
  >;
}

export class PrismaRecurringTransactionRepository implements IRecurringTransactionRepository {
  constructor(private readonly prisma: PrismaRecurringTransactionClient) {}

  async create(recurringTransaction: RecurringTransaction): Promise<RecurringTransaction> {
    try {
      const created = await this.prisma.recurringTransaction.create({
        data: {
          id: recurringTransaction.id,
          userId: recurringTransaction.userId,
          accountId: recurringTransaction.accountId,
          destinationAccountId: recurringTransaction.destinationAccountId,
          categoryId: recurringTransaction.categoryId,
          name: recurringTransaction.name,
          description: recurringTransaction.description,
          amount: recurringTransaction.amount.toFixed(2),
          type: PrismaTransactionType[recurringTransaction.type],
          frequency: PrismaRecurringFrequency[recurringTransaction.frequency],
          interval: recurringTransaction.interval,
          startDate: civilDateToUtcDate(recurringTransaction.startDate),
          endDate:
            recurringTransaction.endDate === null
              ? null
              : civilDateToUtcDate(recurringTransaction.endDate),
          nextRunDate: civilDateToUtcDate(recurringTransaction.nextRunDate),
          status: PrismaRecurringTransactionStatus[recurringTransaction.status],
          inactivatedAt: recurringTransaction.inactivatedAt,
          deletedAt: recurringTransaction.deletedAt,
          createdAt: recurringTransaction.createdAt,
          updatedAt: recurringTransaction.updatedAt,
        },
      });
      return RecurringTransactionMapper.toEntity(created as RecurringTransactionRecord);
    } catch (error) {
      throw mapPrismaRecurringTransactionError(error);
    }
  }

  async findByIdAndUserId(id: string, userId: string): Promise<RecurringTransaction | null> {
    const found = await this.prisma.recurringTransaction.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });
    return found ? RecurringTransactionMapper.toEntity(found as RecurringTransactionRecord) : null;
  }

  async findManyByUserId(
    query: RecurringTransactionPaginationQuery,
  ): Promise<PaginatedRecurringTransactionsResult> {
    const conditions: Prisma.RecurringTransactionWhereInput[] = [
      { userId: query.userId },
      { deletedAt: null },
    ];

    if (query.status !== undefined) {
      conditions.push({ status: PrismaRecurringTransactionStatus[query.status] });
    }
    if (query.type !== undefined) {
      conditions.push({ type: PrismaTransactionType[query.type] });
    }
    if (query.accountId !== undefined) {
      conditions.push({
        OR: [{ accountId: query.accountId }, { destinationAccountId: query.accountId }],
      });
    }
    if (query.categoryId !== undefined) {
      conditions.push({ categoryId: query.categoryId });
    }
    if (query.frequency !== undefined) {
      conditions.push({ frequency: PrismaRecurringFrequency[query.frequency] });
    }
    if (query.search) {
      const term = query.search.trim();
      conditions.push({
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { description: { contains: term, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.RecurringTransactionWhereInput = { AND: conditions };
    const orderBy = buildOrderBy(query.sortBy, query.sortOrder);

    const activeBaseWhere: Prisma.RecurringTransactionWhereInput = {
      userId: query.userId,
      deletedAt: null,
      status: PrismaRecurringTransactionStatus.ACTIVE,
    };

    const [records, total, activeCount, inactiveCount, closedCount, activeIncomeAgg, activeExpenseAgg] =
      await Promise.all([
        this.prisma.recurringTransaction.findMany({
          where,
          orderBy,
          skip: query.offset,
          take: query.pageSize,
        }),
        this.prisma.recurringTransaction.count({ where }),
        this.prisma.recurringTransaction.count({ where: activeBaseWhere }),
        this.prisma.recurringTransaction.count({
          where: {
            userId: query.userId,
            deletedAt: null,
            status: PrismaRecurringTransactionStatus.INACTIVE,
          },
        }),
        this.prisma.recurringTransaction.count({
          where: {
            userId: query.userId,
            deletedAt: null,
            status: PrismaRecurringTransactionStatus.CLOSED,
          },
        }),
        this.prisma.recurringTransaction.aggregate({
          where: { ...activeBaseWhere, type: PrismaTransactionType.INCOME },
          _sum: { amount: true },
        }),
        this.prisma.recurringTransaction.aggregate({
          where: { ...activeBaseWhere, type: PrismaTransactionType.EXPENSE },
          _sum: { amount: true },
        }),
      ]);

    return {
      items: records.map((record) =>
        RecurringTransactionMapper.toEntity(record as RecurringTransactionRecord),
      ),
      total,
      summary: {
        activeCount,
        inactiveCount,
        closedCount,
        totalActiveIncome: decimalToNumber(activeIncomeAgg._sum.amount),
        totalActiveExpense: decimalToNumber(activeExpenseAgg._sum.amount),
      },
    };
  }

  async update(recurringTransaction: RecurringTransaction): Promise<RecurringTransaction> {
    try {
      const updatedCount = await this.prisma.recurringTransaction.updateMany({
        where: {
          id: recurringTransaction.id,
          userId: recurringTransaction.userId,
          deletedAt: null,
        },
        data: {
          accountId: recurringTransaction.accountId,
          destinationAccountId: recurringTransaction.destinationAccountId,
          categoryId: recurringTransaction.categoryId,
          name: recurringTransaction.name,
          description: recurringTransaction.description,
          amount: recurringTransaction.amount.toFixed(2),
          type: PrismaTransactionType[recurringTransaction.type],
          frequency: PrismaRecurringFrequency[recurringTransaction.frequency],
          interval: recurringTransaction.interval,
          startDate: civilDateToUtcDate(recurringTransaction.startDate),
          endDate:
            recurringTransaction.endDate === null
              ? null
              : civilDateToUtcDate(recurringTransaction.endDate),
          nextRunDate: civilDateToUtcDate(recurringTransaction.nextRunDate),
          status: PrismaRecurringTransactionStatus[recurringTransaction.status],
          inactivatedAt: recurringTransaction.inactivatedAt,
          updatedAt: recurringTransaction.updatedAt,
        },
      });

      if (updatedCount.count === 0) {
        throw recurringTransactionNotFoundError();
      }

      const updated = await this.prisma.recurringTransaction.findUniqueOrThrow({
        where: { id: recurringTransaction.id },
      });

      return RecurringTransactionMapper.toEntity(updated as RecurringTransactionRecord);
    } catch (error) {
      throw mapPrismaRecurringTransactionError(error);
    }
  }

  async softDelete(recurringTransaction: RecurringTransaction): Promise<boolean> {
    if (recurringTransaction.deletedAt === null) {
      throw new TypeError("A recorrência deve possuir deletedAt definido para exclusão lógica.");
    }

    try {
      const result = await this.prisma.recurringTransaction.updateMany({
        where: {
          id: recurringTransaction.id,
          userId: recurringTransaction.userId,
          deletedAt: null,
        },
        data: {
          deletedAt: recurringTransaction.deletedAt,
          updatedAt: recurringTransaction.updatedAt,
        },
      });
      return result.count > 0;
    } catch (error) {
      throw mapPrismaRecurringTransactionError(error);
    }
  }
}

function buildOrderBy(
  sortBy: RecurringTransactionSortBy,
  sortOrder: "asc" | "desc",
): Prisma.RecurringTransactionOrderByWithRelationInput[] {
  switch (sortBy) {
    case RecurringTransactionSortBy.AMOUNT:
      return [{ amount: sortOrder }, { nextRunDate: "asc" }, { createdAt: "desc" }, { id: "asc" }];
    case RecurringTransactionSortBy.NAME:
      return [{ name: sortOrder }, { nextRunDate: "asc" }, { id: "asc" }];
    case RecurringTransactionSortBy.CREATED_AT:
      return [{ createdAt: sortOrder }, { id: "asc" }];
    case RecurringTransactionSortBy.NEXT_RUN_DATE:
    default:
      return [{ nextRunDate: sortOrder }, { createdAt: "desc" }, { id: "asc" }];
  }
}

function civilDateToUtcDate(civilDate: string): Date {
  return new Date(`${civilDate}T00:00:00.000Z`);
}

function recurringTransactionNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: ErrorCode.NOT_FOUND,
    message: "Recorrência não encontrada.",
  });
}

function mapPrismaRecurringTransactionError(error: unknown): unknown {
  if (error instanceof AppError) return error;
  if (!error || typeof error !== "object" || !("code" in error)) return error;
  if (error.code === "P2003") {
    return new AppError({
      status: 404,
      code: ErrorCode.NOT_FOUND,
      message: "Recurso vinculado à recorrência não encontrado.",
      cause: error,
    });
  }
  if (error.code === "P2025") {
    return new AppError({
      status: 404,
      code: ErrorCode.NOT_FOUND,
      message: "Recorrência não encontrada.",
      cause: error,
    });
  }
  return error;
}
