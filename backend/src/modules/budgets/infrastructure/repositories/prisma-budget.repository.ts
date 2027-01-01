import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import {
  CategoryStatus as PrismaCategoryStatus,
  TransactionStatus as PrismaTransactionStatus,
  TransactionType as PrismaTransactionType,
  UserStatus as PrismaUserStatus,
} from "../../../../../generated/prisma/enums.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import {
  BudgetMapper,
  decimalToNumber,
  type BudgetCategoryRecord,
  type BudgetRecord,
} from "../../application/mappers/budget.mapper.js";
import {
  Budget,
  calculateBudgetMetrics,
  formatBudgetCompetence,
  roundCurrency,
} from "../../domain/entities/budget.entity.js";
import {
  BudgetAlertStatus,
  BudgetSortBy,
  SortOrder,
} from "../../domain/enums/budget.enums.js";
import type { IBudgetRepository } from "../../domain/interfaces/budget-repository.interface.js";
import type {
  AutoRenewBudgetsResult,
  BudgetListQuery,
  BudgetMonthSummary,
  BudgetWithUsage,
  PaginatedBudgetsResult,
} from "../../domain/interfaces/budget.interfaces.js";

const CATEGORY_SELECT = {
  id: true,
  name: true,
  color: true,
  icon: true,
  status: true,
  isDefault: true,
} as const;

export interface PrismaBudgetClient {
  budget: Pick<
    PrismaClient["budget"],
    | "create"
    | "createMany"
    | "findFirst"
    | "findMany"
    | "updateMany"
    | "findUniqueOrThrow"
    | "deleteMany"
  >;
  transaction?: Pick<PrismaClient["transaction"], "groupBy"> | undefined;
  $transaction?: PrismaClient["$transaction"] | undefined;
}

interface BudgetTransactionClient {
  budget: Pick<PrismaClient["budget"], "createMany" | "updateMany">;
}

interface CategoryExpenseTotals {
  confirmed: number;
  pending: number;
}

export class PrismaBudgetRepository implements IBudgetRepository {
  constructor(private readonly prisma: PrismaBudgetClient) {}

  async create(budget: Budget): Promise<BudgetWithUsage> {
    try {
      const created = await this.prisma.budget.create({
        data: {
          id: budget.id,
          userId: budget.userId,
          categoryId: budget.categoryId,
          year: budget.year,
          month: budget.month,
          limitAmount: budget.limitAmount.toFixed(2),
          notes: budget.notes,
          autoRenew: budget.autoRenew,
          autoRenewedToCompetence: budget.autoRenewedToCompetence,
          createdAt: budget.createdAt,
          updatedAt: budget.updatedAt,
        },
        include: { category: { select: CATEGORY_SELECT } },
      });

      const totals = await this.aggregateExpensesByCategory(
        budget.userId,
        budget.year,
        budget.month,
        [budget.categoryId],
      );
      return buildBudgetWithUsage(created as BudgetRecordWithCategory, totals);
    } catch (error) {
      throw mapPrismaBudgetError(error);
    }
  }

  async createMany(budgets: Budget[]): Promise<BudgetWithUsage[]> {
    if (budgets.length === 0) return [];
    const first = budgets[0]!;
    const ids = budgets.map((item) => item.id);

    try {
      await this.prisma.budget.createMany({
        data: budgets.map((budget) => ({
          id: budget.id,
          userId: budget.userId,
          categoryId: budget.categoryId,
          year: budget.year,
          month: budget.month,
          limitAmount: budget.limitAmount.toFixed(2),
          notes: budget.notes,
          autoRenew: budget.autoRenew,
          autoRenewedToCompetence: budget.autoRenewedToCompetence,
          createdAt: budget.createdAt,
          updatedAt: budget.updatedAt,
        })),
        skipDuplicates: true,
      });

      const createdRecords = await this.prisma.budget.findMany({
        where: {
          userId: first.userId,
          id: { in: ids },
        },
        include: { category: { select: CATEGORY_SELECT } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });

      const categoryIds = createdRecords.map((record) => record.categoryId);
      const totals = await this.aggregateExpensesByCategory(
        first.userId,
        first.year,
        first.month,
        categoryIds,
      );

      return createdRecords.map((record) =>
        buildBudgetWithUsage(record as BudgetRecordWithCategory, totals),
      );
    } catch (error) {
      throw mapPrismaBudgetError(error);
    }
  }

  async findByIdAndUserId(id: string, userId: string): Promise<BudgetWithUsage | null> {
    const found = await this.prisma.budget.findFirst({
      where: { id, userId },
      include: { category: { select: CATEGORY_SELECT } },
    });
    if (!found) return null;

    const totals = await this.aggregateExpensesByCategory(
      found.userId,
      found.year,
      found.month,
      [found.categoryId],
    );
    return buildBudgetWithUsage(found as BudgetRecordWithCategory, totals);
  }

  async findByUserCategoryAndCompetence(
    userId: string,
    categoryId: string,
    year: number,
    month: number,
  ): Promise<Budget | null> {
    const found = await this.prisma.budget.findFirst({
      where: { userId, categoryId, year, month },
    });
    return found ? BudgetMapper.toEntity(found as BudgetRecord) : null;
  }

  async findAllByUserAndCompetence(
    userId: string,
    year: number,
    month: number,
  ): Promise<BudgetWithUsage[]> {
    const records = await this.prisma.budget.findMany({
      where: { userId, year, month },
      include: { category: { select: CATEGORY_SELECT } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    if (records.length === 0) return [];

    const categoryIds = records.map((record) => record.categoryId);
    const totals = await this.aggregateExpensesByCategory(userId, year, month, categoryIds);
    return records.map((record) =>
      buildBudgetWithUsage(record as BudgetRecordWithCategory, totals),
    );
  }

  async findManyByUserId(query: BudgetListQuery): Promise<PaginatedBudgetsResult> {
    const allInMonth = await this.findAllByUserAndCompetence(
      query.userId,
      query.year,
      query.month,
    );
    const summary = computeMonthSummary(query.year, query.month, allInMonth);

    const searchTerm = query.search?.trim().toLowerCase();
    const filtered = allInMonth.filter((entry) => {
      if (query.alertStatus !== undefined && entry.metrics.alertStatus !== query.alertStatus) {
        return false;
      }
      if (searchTerm) {
        const matchesCategory = entry.category.name.toLowerCase().includes(searchTerm);
        const matchesNotes = (entry.budget.notes ?? "").toLowerCase().includes(searchTerm);
        if (!matchesCategory && !matchesNotes) return false;
      }
      return true;
    });

    const sorted = sortBudgetEntries(filtered, query.sortBy, query.sortOrder);

    return {
      items: sorted.slice(query.offset, query.offset + query.pageSize),
      total: sorted.length,
      summary,
    };
  }

  async update(budget: Budget): Promise<BudgetWithUsage> {
    try {
      const updatedCount = await this.prisma.budget.updateMany({
        where: { id: budget.id, userId: budget.userId },
        data: {
          limitAmount: budget.limitAmount.toFixed(2),
          notes: budget.notes,
          autoRenew: budget.autoRenew,
          updatedAt: budget.updatedAt,
        },
      });
      if (updatedCount.count === 0) {
        throw budgetNotFoundError();
      }

      const updated = await this.prisma.budget.findUniqueOrThrow({
        where: { id: budget.id },
        include: { category: { select: CATEGORY_SELECT } },
      });

      const totals = await this.aggregateExpensesByCategory(
        budget.userId,
        budget.year,
        budget.month,
        [budget.categoryId],
      );
      return buildBudgetWithUsage(updated as BudgetRecordWithCategory, totals);
    } catch (error) {
      throw mapPrismaBudgetError(error);
    }
  }

  async deleteByIdAndUserId(id: string, userId: string): Promise<boolean> {
    try {
      const result = await this.prisma.budget.deleteMany({
        where: { id, userId },
      });
      return result.count > 0;
    } catch (error) {
      throw mapPrismaBudgetError(error);
    }
  }

  async autoRenewEligibleBudgetsForUser(
    userId: string,
    targetYear: number,
    targetMonth: number,
    now: Date = new Date(),
  ): Promise<AutoRenewBudgetsResult> {
    const targetCompetence = formatBudgetCompetence(targetYear, targetMonth);

    // Consulta indexada rápida: retorna imediatamente quando não há candidatos pendentes.
    const candidateRecords = await this.prisma.budget.findMany({
      where: {
        userId,
        autoRenew: true,
        autoRenewedToCompetence: null,
        category: { status: PrismaCategoryStatus.ACTIVE },
        OR: [
          { year: { lt: targetYear } },
          { year: targetYear, month: { lt: targetMonth } },
        ],
      },
      orderBy: [{ year: "desc" }, { month: "desc" }, { id: "asc" }],
    });

    if (candidateRecords.length === 0) {
      return { createdCount: 0, markedSourceCount: 0 };
    }

    // Garante que apenas o orçamento mais recente da categoria anterior ao alvo determina a renovação.
    const candidateCategoryIds = [...new Set(candidateRecords.map((item) => item.categoryId))];
    const priorRecords = await this.prisma.budget.findMany({
      where: {
        userId,
        categoryId: { in: candidateCategoryIds },
        OR: [
          { year: { lt: targetYear } },
          { year: targetYear, month: { lt: targetMonth } },
        ],
      },
      orderBy: [{ year: "desc" }, { month: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    });

    const latestByCategory = new Map<string, (typeof priorRecords)[number]>();
    for (const record of priorRecords) {
      if (!latestByCategory.has(record.categoryId)) {
        latestByCategory.set(record.categoryId, record);
      }
    }

    const eligibleSources = candidateRecords
      .filter((candidate) => latestByCategory.get(candidate.categoryId)?.id === candidate.id)
      .sort((a, b) => a.id.localeCompare(b.id));

    if (eligibleSources.length === 0) {
      return { createdCount: 0, markedSourceCount: 0 };
    }

    const executeRenewal = async (tx: BudgetTransactionClient): Promise<AutoRenewBudgetsResult> => {
      const claimedSources: typeof eligibleSources = [];
      for (const source of eligibleSources) {
        const claimed = await tx.budget.updateMany({
          where: {
            id: source.id,
            userId,
            autoRenewedToCompetence: null,
          },
          data: {
            autoRenewedToCompetence: targetCompetence,
            updatedAt: now,
          },
        });
        if (claimed.count === 1) {
          claimedSources.push(source);
        }
      }

      if (claimedSources.length === 0) {
        return { createdCount: 0, markedSourceCount: 0 };
      }

      const created = await tx.budget.createMany({
        data: claimedSources.map((source) => ({
          id: randomUUID(),
          userId,
          categoryId: source.categoryId,
          year: targetYear,
          month: targetMonth,
          limitAmount: source.limitAmount,
          notes: source.notes,
          autoRenew: true,
          autoRenewedToCompetence: null,
          createdAt: now,
          updatedAt: now,
        })),
        skipDuplicates: true,
      });

      return {
        createdCount: created.count,
        markedSourceCount: claimedSources.length,
      };
    };

    if (typeof this.prisma.$transaction === "function") {
      return this.prisma.$transaction((tx) => executeRenewal(tx as BudgetTransactionClient));
    }
    return executeRenewal(this.prisma as BudgetTransactionClient);
  }

  async findActiveUserIdsWithPendingAutoRenewal(
    targetYear: number,
    targetMonth: number,
    limit: number,
    afterUserId?: string,
  ): Promise<string[]> {
    const rows = await this.prisma.budget.findMany({
      where: {
        autoRenew: true,
        autoRenewedToCompetence: null,
        ...(afterUserId ? { userId: { gt: afterUserId } } : {}),
        OR: [
          { year: { lt: targetYear } },
          { year: targetYear, month: { lt: targetMonth } },
        ],
        category: { status: PrismaCategoryStatus.ACTIVE },
        user: { status: PrismaUserStatus.ACTIVE },
      },
      distinct: ["userId"],
      select: { userId: true },
      orderBy: [{ userId: "asc" }],
      take: limit,
    });

    return rows.map((row) => row.userId);
  }

  /** Agrega despesas confirmadas e pendentes por categoria em uma única consulta groupBy (sem N+1). */
  private async aggregateExpensesByCategory(
    userId: string,
    year: number,
    month: number,
    categoryIds: readonly string[],
  ): Promise<Map<string, CategoryExpenseTotals>> {
    const totals = new Map<string, CategoryExpenseTotals>();
    if (categoryIds.length === 0 || !this.prisma.transaction) {
      return totals;
    }

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const nextMonthStart = new Date(Date.UTC(year, month, 1));

    const grouped = await this.prisma.transaction.groupBy({
      by: ["categoryId", "status"],
      where: {
        userId,
        deletedAt: null,
        type: PrismaTransactionType.EXPENSE,
        categoryId: { in: [...categoryIds] },
        transactionDate: { gte: monthStart, lt: nextMonthStart },
      },
      _sum: { amount: true },
    });

    for (const row of grouped) {
      if (!row.categoryId) continue;
      const current = totals.get(row.categoryId) ?? { confirmed: 0, pending: 0 };
      const sumAmount = decimalToNumber(row._sum?.amount);
      if (row.status === PrismaTransactionStatus.CONFIRMED) {
        current.confirmed = roundCurrency(current.confirmed + sumAmount);
      } else if (row.status === PrismaTransactionStatus.PENDING) {
        current.pending = roundCurrency(current.pending + sumAmount);
      }
      totals.set(row.categoryId, current);
    }

    return totals;
  }
}

type BudgetRecordWithCategory = BudgetRecord & { category: BudgetCategoryRecord };

function buildBudgetWithUsage(
  record: BudgetRecordWithCategory,
  expenseTotals: Map<string, CategoryExpenseTotals>,
): BudgetWithUsage {
  const budget = BudgetMapper.toEntity(record);
  const category = BudgetMapper.toCategorySnapshot(record.category);
  const categoryExpenses = expenseTotals.get(budget.categoryId) ?? { confirmed: 0, pending: 0 };
  const metrics = calculateBudgetMetrics(
    budget.limitAmount,
    categoryExpenses.confirmed,
    categoryExpenses.pending,
  );
  return { budget, category, metrics };
}

export function computeMonthSummary(
  year: number,
  month: number,
  entries: readonly BudgetWithUsage[],
): BudgetMonthSummary {
  let totalLimit = 0;
  let totalSpent = 0;
  let totalPending = 0;
  let onTrackCount = 0;
  let warningCount = 0;
  let exceededCount = 0;

  for (const entry of entries) {
    totalLimit = roundCurrency(totalLimit + entry.budget.limitAmount);
    totalSpent = roundCurrency(totalSpent + entry.metrics.spentAmount);
    totalPending = roundCurrency(totalPending + entry.metrics.pendingAmount);

    if (entry.metrics.alertStatus === BudgetAlertStatus.EXCEEDED) {
      exceededCount += 1;
    } else if (entry.metrics.alertStatus === BudgetAlertStatus.WARNING) {
      warningCount += 1;
    } else {
      onTrackCount += 1;
    }
  }

  const totalRemaining = roundCurrency(totalLimit - totalSpent);
  const overallPercentage =
    totalLimit > 0 ? Number(((totalSpent / totalLimit) * 100).toFixed(1)) : 0;

  return {
    year,
    month,
    totalLimit,
    totalSpent,
    totalPending,
    totalRemaining,
    overallPercentage,
    onTrackCount,
    warningCount,
    exceededCount,
  };
}

export function sortBudgetEntries(
  entries: readonly BudgetWithUsage[],
  sortBy: BudgetSortBy,
  sortOrder: SortOrder,
): BudgetWithUsage[] {
  const direction = sortOrder === SortOrder.ASC ? 1 : -1;
  return [...entries].sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case BudgetSortBy.LIMIT_AMOUNT:
        cmp = a.budget.limitAmount - b.budget.limitAmount;
        break;
      case BudgetSortBy.SPENT_AMOUNT:
        cmp = a.metrics.spentAmount - b.metrics.spentAmount;
        break;
      case BudgetSortBy.CATEGORY_NAME:
        cmp = a.category.name.localeCompare(b.category.name, "pt-BR");
        break;
      case BudgetSortBy.CREATED_AT:
        cmp = a.budget.createdAt.getTime() - b.budget.createdAt.getTime();
        break;
      case BudgetSortBy.USAGE_PERCENTAGE:
      default:
        cmp = a.metrics.usagePercentage - b.metrics.usagePercentage;
        break;
    }

    if (cmp !== 0) return cmp * direction;
    return a.category.name.localeCompare(b.category.name, "pt-BR");
  });
}

function budgetNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: ErrorCode.NOT_FOUND,
    message: "Orçamento não encontrado.",
  });
}

function mapPrismaBudgetError(error: unknown): unknown {
  if (error instanceof AppError) return error;
  if (!error || typeof error !== "object" || !("code" in error)) return error;
  if (error.code === "P2002") {
    return new AppError({
      status: 409,
      code: ErrorCode.CONFLICT,
      message: "Já existe um orçamento cadastrado para esta categoria neste mês.",
      cause: error,
    });
  }
  if (error.code === "P2003") {
    return new AppError({
      status: 404,
      code: ErrorCode.NOT_FOUND,
      message: "Categoria vinculada ao orçamento não encontrada.",
      cause: error,
    });
  }
  if (error.code === "P2025") {
    return new AppError({
      status: 404,
      code: ErrorCode.NOT_FOUND,
      message: "Orçamento não encontrado.",
      cause: error,
    });
  }
  return error;
}
