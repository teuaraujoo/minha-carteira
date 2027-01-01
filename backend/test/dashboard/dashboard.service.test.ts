import assert from "node:assert/strict";
import test from "node:test";
import { AccountType } from "../../src/modules/accounts/domain/enums/account.enums.js";
import {
  BudgetAlertStatus,
  BudgetSortBy,
  BudgetsService,
  SortOrder,
  type ListBudgetsQueryDto,
  type PaginatedBudgetsResponseDto,
} from "../../src/modules/budgets/index.js";
import { CategoryStatus } from "../../src/modules/categories/domain/enums/category.enums.js";
import {
  DashboardPendingDueState,
  DashboardService,
  PrismaDashboardRepository,
  type DashboardAccountRecord,
  type DashboardMonthlyTypeTotal,
  type DashboardPendingData,
  type DashboardTransactionItemRecord,
  type IDashboardRepository,
  type PrismaDashboardClient,
} from "../../src/modules/dashboard/index.js";
import {
  TransactionStatus,
  TransactionType,
} from "../../src/modules/transactions/domain/enums/transaction.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

const ownerId = "11111111-1111-4111-8111-111111111111";

class FakeDashboardRepository implements IDashboardRepository {
  accountsByUser = new Map<string, DashboardAccountRecord[]>();
  monthlyTotalsByUser = new Map<string, DashboardMonthlyTypeTotal[]>();
  pendingByUser = new Map<string, DashboardPendingData>();
  recentByUser = new Map<string, DashboardTransactionItemRecord[]>();
  recordedCalls: Array<{ method: string; userId: string; extra?: unknown }> = [];

  async findActiveAccounts(userId: string): Promise<DashboardAccountRecord[]> {
    this.recordedCalls.push({ method: "findActiveAccounts", userId });
    return this.accountsByUser.get(userId) ?? [];
  }

  async aggregateConfirmedMonthlyTotals(
    userId: string,
    rangeStart: Date,
    rangeEndExclusive: Date,
  ): Promise<DashboardMonthlyTypeTotal[]> {
    this.recordedCalls.push({
      method: "aggregateConfirmedMonthlyTotals",
      userId,
      extra: {
        rangeStart: rangeStart.toISOString(),
        rangeEndExclusive: rangeEndExclusive.toISOString(),
      },
    });
    return this.monthlyTotalsByUser.get(userId) ?? [];
  }

  async getPendingSummaryAndItems(
    userId: string,
    todayCivilDate: Date,
    limit: number,
  ): Promise<DashboardPendingData> {
    this.recordedCalls.push({
      method: "getPendingSummaryAndItems",
      userId,
      extra: { todayCivilDate: todayCivilDate.toISOString(), limit },
    });
    return (
      this.pendingByUser.get(userId) ?? {
        totalCount: 0,
        overdueCount: 0,
        totalPendingIncome: 0,
        totalPendingExpense: 0,
        items: [],
      }
    );
  }

  async findRecentTransactions(
    userId: string,
    limit: number,
  ): Promise<DashboardTransactionItemRecord[]> {
    this.recordedCalls.push({
      method: "findRecentTransactions",
      userId,
      extra: { limit },
    });
    return this.recentByUser.get(userId) ?? [];
  }
}

test("DashboardService orquestra repositório e BudgetsService em paralelo com isolamento por userId", async () => {
  const repo = new FakeDashboardRepository();
  repo.accountsByUser.set(ownerId, [
    {
      id: "acc-1",
      name: "Nubank",
      type: AccountType.DIGITAL,
      institution: "Nubank",
      color: "#5B21B6",
      currentBalance: 3500.4,
    },
    {
      id: "acc-2",
      name: "Carteira",
      type: AccountType.CASH,
      institution: null,
      color: "#0F766E",
      currentBalance: 499.6,
    },
    {
      id: "acc-3",
      name: "XP Renda Fixa",
      type: AccountType.INVESTMENT,
      institution: "XP Investimentos",
      color: "#012048",
      currentBalance: 12500.75,
    },
  ]);

  repo.monthlyTotalsByUser.set(ownerId, [
    { year: 2026, month: 9, type: TransactionType.INCOME, total: 5000 },
    { year: 2026, month: 10, type: TransactionType.INCOME, total: 4000 },
    { year: 2026, month: 10, type: TransactionType.EXPENSE, total: 2500 },
    { year: 2026, month: 11, type: TransactionType.INCOME, total: 6000 },
    { year: 2026, month: 11, type: TransactionType.EXPENSE, total: 7200 },
  ]);

  repo.pendingByUser.set(ownerId, {
    totalCount: 4,
    overdueCount: 1,
    totalPendingIncome: 1200,
    totalPendingExpense: 850.5,
    items: [
      {
        id: "tx-p1",
        description: "Internet fibra",
        amount: 149.9,
        type: TransactionType.EXPENSE,
        status: TransactionStatus.PENDING,
        transactionDate: "2026-12-05",
        accountId: "acc-1",
        accountName: "Nubank",
        categoryId: "cat-1",
        categoryName: "Moradia",
        categoryColor: "#015363",
        recurringTransactionId: null,
        recurrenceOccurrenceDate: null,
      },
      {
        id: "tx-p2",
        description: "Freela UI",
        amount: 1200,
        type: TransactionType.INCOME,
        status: TransactionStatus.PENDING,
        transactionDate: "2026-12-06",
        accountId: "acc-1",
        accountName: "Nubank",
        categoryId: null,
        categoryName: null,
        categoryColor: null,
        recurringTransactionId: null,
        recurrenceOccurrenceDate: null,
      },
      {
        id: "tx-p3",
        description: "Academia",
        amount: 120,
        type: TransactionType.EXPENSE,
        status: TransactionStatus.PENDING,
        transactionDate: "2026-12-10",
        accountId: "acc-2",
        accountName: "Carteira",
        categoryId: "cat-2",
        categoryName: "Saúde",
        categoryColor: "#16A34A",
        recurringTransactionId: null,
        recurrenceOccurrenceDate: null,
      },
    ],
  });

  repo.recentByUser.set(ownerId, [
    {
      id: "tx-r1",
      description: "Supermercado",
      amount: 320.45,
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CONFIRMED,
      transactionDate: "2026-12-06",
      accountId: "acc-1",
      accountName: "Nubank",
      categoryId: "cat-3",
      categoryName: "Alimentação",
      categoryColor: "#00C7C4",
      recurringTransactionId: null,
      recurrenceOccurrenceDate: null,
    },
  ]);

  const budgetCalls: ListBudgetsQueryDto[] = [];
  const fakeBudgetsService = {
    listBudgets: async (query: ListBudgetsQueryDto): Promise<PaginatedBudgetsResponseDto> => {
      budgetCalls.push(query);
      return {
        items: [
          {
            id: "bud-1",
            categoryId: "cat-3",
            category: {
              id: "cat-3",
              name: "Alimentação",
              color: "#00C7C4",
              icon: "utensils",
              status: CategoryStatus.ACTIVE,
              isDefault: true,
            },
            year: query.year ?? 2026,
            month: query.month ?? 11,
            limitAmount: 1000,
            notes: null,
            autoRenew: false,
            spentAmount: 900,
            pendingAmount: 50,
            remainingAmount: 100,
            usagePercentage: 90,
            alertStatus: BudgetAlertStatus.WARNING,
            createdAt: "2026-11-01T00:00:00.000Z",
            updatedAt: "2026-11-01T00:00:00.000Z",
          },
        ],
        meta: {
          page: 1,
          pageSize: 5,
          total: 7,
          totalPages: 2,
          year: 2026,
          month: 11,
          totalLimit: 3000,
          totalSpent: 2100,
          totalPending: 150,
          totalRemaining: 900,
          overallPercentage: 70,
          onTrackCount: 5,
          warningCount: 1,
          exceededCount: 1,
        },
      };
    },
  } as unknown as BudgetsService;

  const service = new DashboardService(
    repo,
    fakeBudgetsService,
    noopLogger,
    () => new Date("2026-12-06T12:00:00.000Z"),
  );

  const result = await service.getDashboard({
    userId: ownerId,
    competence: "2026-11",
    months: 6,
  });

  assert.equal(result.competence, "2026-11");
  assert.equal(result.previousCompetence, "2026-10");
  assert.equal(result.monthsWindow, 6);

  assert.deepEqual(result.summary, {
    consolidatedBalance: 4000,
    consolidatedAccountsCount: 2,
    investmentsBalance: 12500.75,
    investmentAccountsCount: 1,
    activeAccountsCount: 3,
    monthlyIncome: 6000,
    previousMonthlyIncome: 4000,
    incomeChangePercentage: 50,
    monthlyExpense: 7200,
    previousMonthlyExpense: 2500,
    expenseChangePercentage: 188,
    monthlyResult: -1200,
  });

  assert.equal(result.monthlyFlow.length, 6);
  assert.deepEqual(result.monthlyFlow[0], {
    competence: "2026-06",
    year: 2026,
    month: 6,
    income: 0,
    expense: 0,
    result: 0,
  });
  assert.deepEqual(result.monthlyFlow[5], {
    competence: "2026-11",
    year: 2026,
    month: 11,
    income: 6000,
    expense: 7200,
    result: -1200,
  });

  assert.equal(result.budgets.summary.totalBudgets, 7);
  assert.equal(result.budgets.items.length, 1);
  assert.equal(result.budgets.items[0]?.categoryName, "Alimentação");

  assert.equal(result.pendingTransactions.items[0]?.dueState, DashboardPendingDueState.OVERDUE);
  assert.equal(result.pendingTransactions.items[1]?.dueState, DashboardPendingDueState.TODAY);
  assert.equal(result.pendingTransactions.items[2]?.dueState, DashboardPendingDueState.UPCOMING);
  assert.equal(result.recentTransactions.length, 1);

  // Confirma chamada de BudgetsService com parâmetros esperados
  assert.deepEqual(budgetCalls, [
    {
      userId: ownerId,
      year: 2026,
      month: 11,
      page: 1,
      pageSize: 5,
      offset: 0,
      sortBy: BudgetSortBy.USAGE_PERCENTAGE,
      sortOrder: SortOrder.DESC,
    },
  ]);

  // Confirma isolamento estrito por userId em todos os colaboradores
  assert.equal(repo.recordedCalls.length, 4);
  for (const call of repo.recordedCalls) {
    assert.equal(call.userId, ownerId);
  }
});

test("DashboardService retorna listas vazias e variação null quando não há dados anteriores", async () => {
  const repo = new FakeDashboardRepository();
  const fakeBudgetsService = {
    listBudgets: async (): Promise<PaginatedBudgetsResponseDto> => ({
      items: [],
      meta: {
        page: 1,
        pageSize: 5,
        total: 0,
        totalPages: 1,
        year: 2026,
        month: 12,
        totalLimit: 0,
        totalSpent: 0,
        totalPending: 0,
        totalRemaining: 0,
        overallPercentage: 0,
        onTrackCount: 0,
        warningCount: 0,
        exceededCount: 0,
      },
    }),
  } as unknown as BudgetsService;

  const service = new DashboardService(
    repo,
    fakeBudgetsService,
    noopLogger,
    () => new Date("2026-12-06T12:00:00.000Z"),
  );

  const result = await service.getDashboard({ userId: ownerId });

  assert.equal(result.competence, "2026-12");
  assert.equal(result.summary.consolidatedBalance, 0);
  assert.equal(result.summary.consolidatedAccountsCount, 0);
  assert.equal(result.summary.investmentsBalance, 0);
  assert.equal(result.summary.investmentAccountsCount, 0);
  assert.equal(result.summary.activeAccountsCount, 0);
  assert.equal(result.summary.incomeChangePercentage, null);
  assert.equal(result.summary.expenseChangePercentage, null);
  assert.equal(result.accounts.length, 0);
  assert.equal(result.budgets.items.length, 0);
  assert.equal(result.pendingTransactions.items.length, 0);
  assert.equal(result.recentTransactions.length, 0);
});

test("DashboardService isola saldo em investimentos quando há apenas contas INVESTMENT ativas", async () => {
  const repo = new FakeDashboardRepository();
  repo.accountsByUser.set(ownerId, [
    {
      id: "acc-inv-1",
      name: "Tesouro Selic",
      type: AccountType.INVESTMENT,
      institution: "BTG Pactual",
      color: "#012048",
      currentBalance: 4200.5,
    },
    {
      id: "acc-inv-2",
      name: "Ações",
      type: AccountType.INVESTMENT,
      institution: "XP",
      color: "#015363",
      currentBalance: 1799.5,
    },
  ]);

  const fakeBudgetsService = {
    listBudgets: async (): Promise<PaginatedBudgetsResponseDto> => ({
      items: [],
      meta: {
        page: 1,
        pageSize: 5,
        total: 0,
        totalPages: 1,
        year: 2026,
        month: 12,
        totalLimit: 0,
        totalSpent: 0,
        totalPending: 0,
        totalRemaining: 0,
        overallPercentage: 0,
        onTrackCount: 0,
        warningCount: 0,
        exceededCount: 0,
      },
    }),
  } as unknown as BudgetsService;

  const service = new DashboardService(
    repo,
    fakeBudgetsService,
    noopLogger,
    () => new Date("2026-12-06T12:00:00.000Z"),
  );

  const result = await service.getDashboard({ userId: ownerId });

  assert.equal(result.summary.consolidatedBalance, 0);
  assert.equal(result.summary.consolidatedAccountsCount, 0);
  assert.equal(result.summary.investmentsBalance, 6000);
  assert.equal(result.summary.investmentAccountsCount, 2);
  assert.equal(result.summary.activeAccountsCount, 2);
  assert.equal(result.accounts.length, 2);
});

test("PrismaDashboardRepository filtra por userId, deletedAt null e usa Prisma.sql parametrizado", async () => {
  const queries: Array<{ strings: readonly string[]; values: readonly unknown[] }> = [];
  const findManyCalls: unknown[] = [];

  const mockPrisma: PrismaDashboardClient = {
    account: {
      findMany: (async (args: unknown) => {
        findManyCalls.push({ model: "account", args });
        return [
          {
            id: "acc-1",
            name: "Principal",
            type: "CHECKING",
            institution: "Itaú",
            color: "#012048",
            currentBalance: "1500.25",
          },
        ];
      }) as unknown as PrismaDashboardClient["account"]["findMany"],
    },
    transaction: {
      groupBy: (async () => [
        { type: "INCOME", _sum: { amount: "300.00" }, _count: { _all: 1 } },
        { type: "EXPENSE", _sum: { amount: "120.50" }, _count: { _all: 2 } },
      ]) as unknown as PrismaDashboardClient["transaction"]["groupBy"],
      count: (async () => 1) as unknown as PrismaDashboardClient["transaction"]["count"],
      findMany: (async (args: unknown) => {
        findManyCalls.push({ model: "transaction", args });
        return [
          {
            id: "tx-1",
            description: "Conta de luz",
            amount: "120.50",
            type: "EXPENSE",
            status: "PENDING",
            transactionDate: new Date("2026-12-05T00:00:00.000Z"),
            accountId: "acc-1",
            categoryId: null,
            recurringTransactionId: null,
            recurrenceOccurrenceDate: null,
            account: { name: "Principal" },
            category: null,
          },
        ];
      }) as unknown as PrismaDashboardClient["transaction"]["findMany"],
    },
    $queryRaw: (async (sqlObj: { strings?: readonly string[]; values?: readonly unknown[] }) => {
      queries.push({
        strings: sqlObj.strings ?? [],
        values: sqlObj.values ?? [],
      });
      return [{ year: 2026, month: 12, type: "INCOME", total: "4200.00" }];
    }) as unknown as PrismaDashboardClient["$queryRaw"],
  };

  const repository = new PrismaDashboardRepository(mockPrisma);

  const accounts = await repository.findActiveAccounts(ownerId);
  assert.equal(accounts[0]?.currentBalance, 1500.25);

  const monthlyTotals = await repository.aggregateConfirmedMonthlyTotals(
    ownerId,
    new Date("2026-07-01T00:00:00.000Z"),
    new Date("2027-01-01T00:00:00.000Z"),
  );
  assert.deepEqual(monthlyTotals, [
    { year: 2026, month: 12, type: TransactionType.INCOME, total: 4200 },
  ]);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0]?.values, [ownerId, "2026-07-01", "2027-01-01"]);

  const pending = await repository.getPendingSummaryAndItems(
    ownerId,
    new Date("2026-12-06T00:00:00.000Z"),
    6,
  );
  assert.equal(pending.totalCount, 3);
  assert.equal(pending.overdueCount, 1);
  assert.equal(pending.totalPendingIncome, 300);
  assert.equal(pending.totalPendingExpense, 120.5);
  assert.equal(pending.items[0]?.transactionDate, "2026-12-05");

  const recent = await repository.findRecentTransactions(ownerId, 6);
  assert.equal(recent.length, 1);
  assert.equal(findManyCalls.length, 3);
});

test("PrismaDashboardRepository exclui TRANSFER do agregado mensal SQL e expõe destinationAccountName nos itens", async () => {
  const sqlChunks: string[] = [];

  const mockPrisma: PrismaDashboardClient = {
    account: {
      findMany: (async () => []) as unknown as PrismaDashboardClient["account"]["findMany"],
    },
    transaction: {
      groupBy: (async () => [
        { type: "INCOME", _sum: { amount: "1000.00" }, _count: { _all: 1 } },
        { type: "EXPENSE", _sum: { amount: "200.00" }, _count: { _all: 1 } },
        { type: "TRANSFER", _sum: { amount: "5000.00" }, _count: { _all: 2 } },
      ]) as unknown as PrismaDashboardClient["transaction"]["groupBy"],
      count: (async () => 0) as unknown as PrismaDashboardClient["transaction"]["count"],
      findMany: (async () => [
        {
          id: "tx-transfer",
          description: "Transferência para corretora",
          amount: "500.00",
          type: "TRANSFER",
          status: "PENDING",
          transactionDate: new Date("2026-12-08T00:00:00.000Z"),
          accountId: "acc-origin",
          destinationAccountId: "acc-dest",
          categoryId: null,
          recurringTransactionId: null,
          recurrenceOccurrenceDate: null,
          account: { name: "Conta Corrente" },
          destinationAccount: { name: "Corretora XP" },
          category: null,
        },
      ]) as unknown as PrismaDashboardClient["transaction"]["findMany"],
    },
    $queryRaw: (async (sqlObj: { strings?: readonly string[] }) => {
      sqlChunks.push((sqlObj.strings ?? []).join("?"));
      return [];
    }) as unknown as PrismaDashboardClient["$queryRaw"],
  };

  const repository = new PrismaDashboardRepository(mockPrisma);

  await repository.aggregateConfirmedMonthlyTotals(
    ownerId,
    new Date("2026-07-01T00:00:00.000Z"),
    new Date("2027-01-01T00:00:00.000Z"),
  );
  assert.match(sqlChunks[0] ?? "", /type IN \('INCOME', 'EXPENSE'\)/);

  const pending = await repository.getPendingSummaryAndItems(
    ownerId,
    new Date("2026-12-06T00:00:00.000Z"),
    6,
  );
  assert.equal(pending.totalPendingIncome, 1000);
  assert.equal(pending.totalPendingExpense, 200);
  assert.equal(pending.items[0]?.destinationAccountId, "acc-dest");
  assert.equal(pending.items[0]?.destinationAccountName, "Corretora XP");

  const recent = await repository.findRecentTransactions(ownerId, 6);
  assert.equal(recent[0]?.destinationAccountId, "acc-dest");
  assert.equal(recent[0]?.destinationAccountName, "Corretora XP");
});
