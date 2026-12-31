import { Prisma, type PrismaClient } from "../../../../../generated/prisma/client.js";
import {
  AccountStatus as PrismaAccountStatus,
  TransactionStatus as PrismaTransactionStatus,
} from "../../../../../generated/prisma/enums.js";
import type { AccountType } from "../../../accounts/domain/enums/account.enums.js";
import type {
  TransactionStatus,
  TransactionType,
} from "../../../transactions/domain/enums/transaction.enums.js";
import { roundMoney } from "../../domain/services/dashboard-metrics.calculator.js";
import type { IDashboardRepository } from "../../domain/interfaces/dashboard-repository.interface.js";
import type {
  DashboardAccountRecord,
  DashboardMonthlyTypeTotal,
  DashboardPendingData,
  DashboardTransactionItemRecord,
} from "../../domain/interfaces/dashboard.interfaces.js";

export interface PrismaDashboardClient {
  account: Pick<PrismaClient["account"], "findMany">;
  transaction: Pick<PrismaClient["transaction"], "groupBy" | "count" | "findMany">;
  $queryRaw: PrismaClient["$queryRaw"];
}

interface RawMonthlyTotalRow {
  year: number | bigint;
  month: number | bigint;
  type: string;
  total: unknown;
}

interface SelectedTransactionRow {
  id: string;
  description: string;
  amount: unknown;
  type: string;
  status: string;
  transactionDate: Date | string;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId: string | null;
  recurringTransactionId: string | null;
  recurrenceOccurrenceDate: Date | string | null;
  account: { name: string };
  destinationAccount?: { name: string } | null;
  category: { name: string; color: string | null } | null;
}

export class PrismaDashboardRepository implements IDashboardRepository {
  constructor(private readonly prisma: PrismaDashboardClient) {}

  async findActiveAccounts(userId: string): Promise<DashboardAccountRecord[]> {
    const records = await this.prisma.account.findMany({
      where: {
        userId,
        status: PrismaAccountStatus.ACTIVE,
      },
      select: {
        id: true,
        name: true,
        type: true,
        institution: true,
        color: true,
        currentBalance: true,
      },
      orderBy: [{ currentBalance: "desc" }, { name: "asc" }],
    });

    return records.map((record) => ({
      id: record.id,
      name: record.name,
      type: record.type as AccountType,
      institution: record.institution,
      color: record.color,
      currentBalance: decimalToMoney(record.currentBalance),
    }));
  }

  async aggregateConfirmedMonthlyTotals(
    userId: string,
    rangeStart: Date,
    rangeEndExclusive: Date,
  ): Promise<DashboardMonthlyTypeTotal[]> {
    const rangeStartDate = toCivilDateString(rangeStart);
    const rangeEndExclusiveDate = toCivilDateString(rangeEndExclusive);

    const rows = await this.prisma.$queryRaw<RawMonthlyTotalRow[]>(Prisma.sql`
      SELECT
        EXTRACT(YEAR FROM transaction_date)::int AS year,
        EXTRACT(MONTH FROM transaction_date)::int AS month,
        type::text AS type,
        COALESCE(SUM(amount), 0) AS total
      FROM transactions
      WHERE user_id = ${userId}::uuid
        AND deleted_at IS NULL
        AND status = 'CONFIRMED'
        AND type IN ('INCOME', 'EXPENSE')
        AND transaction_date >= ${rangeStartDate}::date
        AND transaction_date < ${rangeEndExclusiveDate}::date
      GROUP BY 1, 2, 3
      ORDER BY 1 ASC, 2 ASC
    `);

    return rows.map((row) => ({
      year: Number(row.year),
      month: Number(row.month),
      type: row.type as TransactionType,
      total: decimalToMoney(row.total),
    }));
  }

  async getPendingSummaryAndItems(
    userId: string,
    todayCivilDate: Date,
    limit: number,
  ): Promise<DashboardPendingData> {
    const [groupedTotals, overdueCount, pendingRows] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ["type"],
        where: {
          userId,
          deletedAt: null,
          status: PrismaTransactionStatus.PENDING,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.transaction.count({
        where: {
          userId,
          deletedAt: null,
          status: PrismaTransactionStatus.PENDING,
          transactionDate: { lt: todayCivilDate },
        },
      }),
      this.prisma.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          status: PrismaTransactionStatus.PENDING,
        },
        orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
        take: limit,
        select: {
          id: true,
          description: true,
          amount: true,
          type: true,
          status: true,
          transactionDate: true,
          accountId: true,
          destinationAccountId: true,
          categoryId: true,
          recurringTransactionId: true,
          recurrenceOccurrenceDate: true,
          account: { select: { name: true } },
          destinationAccount: { select: { name: true } },
          category: { select: { name: true, color: true } },
        },
      }),
    ]);

    let totalCount = 0;
    let totalPendingIncome = 0;
    let totalPendingExpense = 0;

    for (const group of groupedTotals) {
      const groupCount = group._count?._all ?? 0;
      const groupAmount = decimalToMoney(group._sum?.amount);
      totalCount += groupCount;
      if (group.type === "INCOME") {
        totalPendingIncome = roundMoney(totalPendingIncome + groupAmount);
      } else if (group.type === "EXPENSE") {
        totalPendingExpense = roundMoney(totalPendingExpense + groupAmount);
      }
    }

    return {
      totalCount,
      overdueCount,
      totalPendingIncome,
      totalPendingExpense,
      items: pendingRows.map((row) => mapTransactionRow(row as SelectedTransactionRow)),
    };
  }

  async findRecentTransactions(
    userId: string,
    limit: number,
  ): Promise<DashboardTransactionItemRecord[]> {
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
      take: limit,
      select: {
        id: true,
        description: true,
        amount: true,
        type: true,
        status: true,
        transactionDate: true,
        accountId: true,
        categoryId: true,
        recurringTransactionId: true,
        recurrenceOccurrenceDate: true,
        account: { select: { name: true } },
        category: { select: { name: true, color: true } },
      },
    });

    return rows.map((row) => mapTransactionRow(row as SelectedTransactionRow));
  }
}

function mapTransactionRow(row: SelectedTransactionRow): DashboardTransactionItemRecord {
  return {
    id: row.id,
    description: row.description,
    amount: decimalToMoney(row.amount),
    type: row.type as TransactionType,
    status: row.status as TransactionStatus,
    transactionDate: toCivilDateString(row.transactionDate),
    accountId: row.accountId,
    accountName: row.account.name,
    destinationAccountId: row.destinationAccountId ?? null,
    destinationAccountName: row.destinationAccount?.name ?? null,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    categoryColor: row.category?.color ?? null,
    recurringTransactionId: row.recurringTransactionId,
    recurrenceOccurrenceDate:
      row.recurrenceOccurrenceDate === null ? null : toCivilDateString(row.recurrenceOccurrenceDate),
  };
}

function decimalToMoney(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") {
    return Number.isFinite(value) ? roundMoney(value) : 0;
  }
  const numeric = Number(String(value));
  if (!Number.isFinite(numeric)) {
    throw new RangeError("Valor decimal inválido retornado pelo banco de dados.");
  }
  return roundMoney(numeric);
}

function toCivilDateString(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new TypeError("Data inválida retornada pelo banco de dados.");
    }
    return value.toISOString().slice(0, 10);
  }
  return value.trim().slice(0, 10);
}
