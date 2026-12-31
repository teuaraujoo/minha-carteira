import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { Router } from "express";
import { createApp } from "../../src/app/app.js";
import {
  Account,
  AccountsService,
  AccountType,
  type AccountDetailMetricsData,
  type AccountDetailMetricsQuery,
  type AccountPaginationQuery,
  type IAccountRepository,
  type PaginatedAccountsResult,
} from "../../src/modules/accounts/index.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import {
  CategoriesService,
  Category,
  CategoryStatus,
  type CategoryPaginationQuery,
  type ICategoryRepository,
  type PaginatedCategoriesResult,
} from "../../src/modules/categories/index.js";
import {
  createRecurringTransactionsRouter,
  RecurringFrequency,
  RecurringTransaction,
  RecurringTransactionSortBy,
  RecurringTransactionsService,
  RecurringTransactionStatus,
  SortOrder,
  TransactionType,
  type IRecurringProcessingRepository,
  type IRecurringTransactionRepository,
  type PaginatedRecurringTransactionsResult,
  type RecurringTransactionPaginationQuery,
} from "../../src/modules/recurring-transactions/index.js";
import { Transaction } from "../../src/modules/transactions/domain/entities/transaction.entity.js";
import { TransactionStatus } from "../../src/modules/transactions/domain/enums/transaction.enums.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";

const origin = "https://carteira.example";
const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const ownerSessionId = "33333333-3333-4333-8333-333333333333";
const otherSessionId = "44444444-4444-4444-8444-444444444444";
const activeAccountId = "55555555-5555-4555-8555-555555555555";
const destinationActiveAccountId = "55555555-5555-4555-8555-555555555556";
const inactiveAccountId = "66666666-6666-4666-8666-666666666666";
const activeCategoryId = "77777777-7777-4777-8777-777777777777";
const transferDefaultCategoryId = "77000000-0000-4000-8000-000000000015";
const inactiveCategoryId = "88888888-8888-4888-8888-888888888888";

class HttpMemoryAccountRepository implements IAccountRepository {
  readonly items: Account[] = [
    Account.create({
      id: activeAccountId,
      userId: ownerId,
      name: "Conta Corrente",
      type: AccountType.CHECKING,
      initialBalance: 1000,
    }),
    Account.create({
      id: destinationActiveAccountId,
      userId: ownerId,
      name: "Corretora XP",
      type: AccountType.INVESTMENT,
      initialBalance: 500,
    }),
    (() => {
      const inactive = Account.create({
        id: inactiveAccountId,
        userId: ownerId,
        name: "Conta Encerrada",
        type: AccountType.DIGITAL,
        initialBalance: 200,
      });
      inactive.deactivate();
      return inactive;
    })(),
  ];

  async create(account: Account): Promise<Account> {
    this.items.push(account);
    return account;
  }
  async findByIdAndUserId(id: string, userId: string): Promise<Account | null> {
    return this.items.find((item) => item.id === id && item.userId === userId) ?? null;
  }
  async findActiveByNormalizedName(): Promise<Account | null> { return null; }
  async findManyByUserId(query: AccountPaginationQuery): Promise<PaginatedAccountsResult> {
    return { items: [], total: 0, summary: { totalBalance: 0, activeCount: 0, inactiveCount: 0 } };
  }
  async update(account: Account): Promise<Account> { return account; }
  async deleteByIdAndUserId(): Promise<boolean> { return false; }
  async countLinkedTransactions(): Promise<number> { return 0; }
  async getDetailMetrics(query: AccountDetailMetricsQuery): Promise<AccountDetailMetricsData> {
    return {
      month: `${String(query.month).padStart(2, "0")}/${query.year}`,
      income: 0,
      expense: 0,
      netResult: 0,
      pending: { count: 0, amount: 0, incomeAmount: 0, expenseAmount: 0 },
      monthlySeries: [],
      categorySpend: [],
    };
  }
}

class HttpMemoryCategoryRepository implements ICategoryRepository {
  readonly items: Category[] = [
    new Category({
      id: activeCategoryId,
      userId: null,
      name: "Moradia",
      color: "#015363",
      icon: "home",
      isDefault: true,
      status: CategoryStatus.ACTIVE,
      createdAt: new Date("2026-11-15T10:00:00.000Z"),
      updatedAt: new Date("2026-11-15T10:00:00.000Z"),
    }),
    new Category({
      id: transferDefaultCategoryId,
      userId: null,
      name: "Transferências",
      color: "#881337",
      icon: "arrow-left-right",
      isDefault: true,
      status: CategoryStatus.ACTIVE,
      createdAt: new Date("2026-11-15T10:00:00.000Z"),
      updatedAt: new Date("2026-11-15T10:00:00.000Z"),
    }),
    (() => {
      const inactive = Category.create({
        id: inactiveCategoryId,
        userId: ownerId,
        name: "Antiga",
      });
      inactive.deactivate();
      return inactive;
    })(),
  ];

  async create(category: Category): Promise<Category> {
    this.items.push(category);
    return category;
  }
  async findAccessibleById(id: string, userId: string): Promise<Category | null> {
    return this.items.find((item) => item.id === id && item.isAccessibleBy(userId)) ?? null;
  }
  async findByNormalizedNameForUser(): Promise<Category | null> { return null; }
  async findDefaultActiveByNormalizedName(normalizedName: string): Promise<Category | null> {
    return (
      this.items.find(
        (item) =>
          item.isDefault &&
          item.status === CategoryStatus.ACTIVE &&
          item.normalizedName === normalizedName,
      ) ?? null
    );
  }
  async findManyAccessibleByUserId(query: CategoryPaginationQuery): Promise<PaginatedCategoriesResult> {
    return { items: [], total: 0, summary: { activeCount: 0, inactiveCount: 0, customCount: 0 } };
  }
  async update(category: Category): Promise<Category> { return category; }
  async deleteByIdAndUserId(): Promise<boolean> { return false; }
  async countLinkedTransactions(): Promise<number> { return 0; }
}

class HttpMemoryRecurringTransactionRepository implements IRecurringTransactionRepository {
  readonly items: RecurringTransaction[] = [];

  async create(recurringTransaction: RecurringTransaction): Promise<RecurringTransaction> {
    this.items.push(recurringTransaction);
    return recurringTransaction;
  }

  async findByIdAndUserId(id: string, userId: string): Promise<RecurringTransaction | null> {
    return (
      this.items.find(
        (item) => item.id === id && item.userId === userId && item.deletedAt === null,
      ) ?? null
    );
  }

  async findManyByUserId(
    query: RecurringTransactionPaginationQuery,
  ): Promise<PaginatedRecurringTransactionsResult> {
    const owned = this.items.filter(
      (item) => item.userId === query.userId && item.deletedAt === null,
    );
    const matching = owned.filter((item) => {
      if (query.status && item.status !== query.status) return false;
      if (query.type && item.type !== query.type) return false;
      if (
        query.accountId &&
        item.accountId !== query.accountId &&
        item.destinationAccountId !== query.accountId
      ) {
        return false;
      }
      if (query.categoryId && item.categoryId !== query.categoryId) return false;
      if (query.frequency && item.frequency !== query.frequency) return false;
      if (query.search) {
        const needle = query.search.toLowerCase();
        if (
          !item.name.toLowerCase().includes(needle) &&
          !(item.description ?? "").toLowerCase().includes(needle)
        ) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...matching].sort((a, b) => {
      let cmp = 0;
      switch (query.sortBy) {
        case RecurringTransactionSortBy.AMOUNT:
          cmp = a.amount - b.amount;
          break;
        case RecurringTransactionSortBy.NAME:
          cmp = a.name.localeCompare(b.name);
          break;
        case RecurringTransactionSortBy.CREATED_AT:
          cmp = a.createdAt.getTime() - b.createdAt.getTime();
          break;
        case RecurringTransactionSortBy.NEXT_RUN_DATE:
        default:
          cmp = a.nextRunDate.localeCompare(b.nextRunDate);
          break;
      }
      return query.sortOrder === SortOrder.ASC ? cmp : -cmp;
    });

    const activeItems = owned.filter((i) => i.status === RecurringTransactionStatus.ACTIVE);
    const inactiveItems = owned.filter((i) => i.status === RecurringTransactionStatus.INACTIVE);
    const closedItems = owned.filter((i) => i.status === RecurringTransactionStatus.CLOSED);

    return {
      items: sorted.slice(query.offset, query.offset + query.pageSize),
      total: sorted.length,
      summary: {
        activeCount: activeItems.length,
        inactiveCount: inactiveItems.length,
        closedCount: closedItems.length,
        totalActiveIncome: Number(
          activeItems
            .filter((i) => i.type === TransactionType.INCOME)
            .reduce((s, i) => s + i.amount, 0)
            .toFixed(2),
        ),
        totalActiveExpense: Number(
          activeItems
            .filter((i) => i.type === TransactionType.EXPENSE)
            .reduce((s, i) => s + i.amount, 0)
            .toFixed(2),
        ),
      },
    };
  }

  async update(recurringTransaction: RecurringTransaction): Promise<RecurringTransaction> {
    const index = this.items.findIndex(
      (item) =>
        item.id === recurringTransaction.id &&
        item.userId === recurringTransaction.userId &&
        item.deletedAt === null,
    );
    if (index < 0) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Recorrência não encontrada.",
      });
    }
    this.items[index] = recurringTransaction;
    return recurringTransaction;
  }

  async softDelete(recurringTransaction: RecurringTransaction): Promise<boolean> {
    const index = this.items.findIndex(
      (item) => item.id === recurringTransaction.id && item.userId === recurringTransaction.userId,
    );
    if (index < 0) return false;
    this.items[index] = recurringTransaction;
    return true;
  }
}

async function withRecurringServer(
  run: (context: {
    baseUrl: string;
    ownerCookie: string;
    otherCookie: string;
    csrfToken: string;
  }) => Promise<void>,
): Promise<void> {
  const accountsRepo = new HttpMemoryAccountRepository();
  const categoriesRepo = new HttpMemoryCategoryRepository();
  const recurringRepo = new HttpMemoryRecurringTransactionRepository();
  const accountsService = new AccountsService(accountsRepo, noopLogger);
  const categoriesService = new CategoriesService(categoriesRepo, noopLogger);
  const recurringService = new RecurringTransactionsService(
    recurringRepo,
    accountsService,
    categoriesService,
    noopLogger,
  );

  const jwtProvider = new JsonWebTokenProvider("segredo-recurring-http-teste", "minha-carteira-api");
  const ownerToken = await jwtProvider.signAccessToken({ userId: ownerId, sessionId: ownerSessionId });
  const otherToken = await jwtProvider.signAccessToken({ userId: otherUserId, sessionId: otherSessionId });
  const csrfToken = createCsrfToken();

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (sessionId) => {
      if (sessionId === ownerSessionId) return { id: ownerSessionId, userId: ownerId } as never;
      if (sessionId === otherSessionId) return { id: otherSessionId, userId: otherUserId } as never;
      return null;
    },
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };
  const userService = {
    findActiveUserById: async (userId: string) => ({
      id: userId,
      role: "USER",
      capabilities: [],
      status: UserStatus.ACTIVE,
    }),
  } as unknown as UserService;

  const recurringTransactionsRouter = createRecurringTransactionsRouter(
    recurringService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    [origin],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    recurringTransactionsRouter,
    allowedOrigins: [origin],
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;

  try {
    await run({
      baseUrl: `http://127.0.0.1:${address.port}/api/v1/recurring-transactions`,
      ownerCookie: `${AUTH_COOKIE_NAMES.access}=${ownerToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      otherCookie: `${AUTH_COOKIE_NAMES.access}=${otherToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      csrfToken,
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

test("rotas /api/v1/recurring-transactions exigem autenticação (401) e CSRF nas mutações (403)", async () => {
  await withRecurringServer(async ({ baseUrl, ownerCookie }) => {
    const unauth = await fetch(baseUrl);
    assert.equal(unauth.status, 401);

    const noCsrf = await fetch(baseUrl, {
      method: "POST",
      headers: { Origin: origin, Cookie: ownerCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        accountId: activeAccountId,
        name: "Sem CSRF",
        amount: 99,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-01",
      }),
    });
    assert.equal(noCsrf.status, 403);
  });
});

test("fluxo completo HTTP de /api/v1/recurring-transactions: CRUD, filtros, status, validação estrita e anti-IDOR", async () => {
  await withRecurringServer(async ({ baseUrl, ownerCookie, otherCookie, csrfToken }) => {
    // Query desconhecida retorna 400.
    const unknownQueryRes = await fetch(`${baseUrl}?foo=bar`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(unknownQueryRes.status, 400);

    // Campo extra no body retorna 400 (.strict()).
    const extraFieldRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        name: "Aluguel",
        amount: 2000,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-05",
        extraField: true,
      }),
    });
    assert.equal(extraFieldRes.status, 400);

    // Conta inativa (409) e categoria inativa (409).
    const inactiveAccRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: inactiveAccountId,
        name: "Conta inativa",
        amount: 100,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-05",
      }),
    });
    assert.equal(inactiveAccRes.status, 409);

    const inactiveCatRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        categoryId: inactiveCategoryId,
        name: "Categoria inativa",
        amount: 100,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-05",
      }),
    });
    assert.equal(inactiveCatRes.status, 409);

    // Cria despesa e receita recorrentes válidas.
    const createExpenseRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        categoryId: activeCategoryId,
        name: "Aluguel apartamento",
        description: "Vencimento todo dia 10",
        amount: 2400,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        interval: 1,
        startDate: "2026-12-10",
      }),
    });
    assert.equal(createExpenseRes.status, 201);
    const expenseBody = (await createExpenseRes.json()) as {
      data: { id: string; nextRunDate: string; status: string; categoryId: string };
    };
    assert.equal(expenseBody.data.nextRunDate, "2026-12-10");
    assert.equal(expenseBody.data.status, RecurringTransactionStatus.ACTIVE);
    assert.equal(expenseBody.data.categoryId, activeCategoryId);

    const createIncomeRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        name: "Salário",
        amount: 7500,
        type: TransactionType.INCOME,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-05",
      }),
    });
    assert.equal(createIncomeRes.status, 201);

    // Listagem filtrada e meta consolidada.
    const listRes = await fetch(
      `${baseUrl}?status=ALL&type=EXPENSE&search=aluguel&sortBy=amount&sortOrder=desc`,
      { headers: { Cookie: ownerCookie } },
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: Array<{ id: string; name: string }>;
      meta: {
        total: number;
        activeCount: number;
        inactiveCount: number;
        totalActiveIncome: number;
        totalActiveExpense: number;
      };
    };
    assert.equal(listBody.data.length, 1);
    assert.equal(listBody.data[0]?.id, expenseBody.data.id);
    assert.equal(listBody.meta.total, 1);
    assert.equal(listBody.meta.activeCount, 2);
    assert.equal(listBody.meta.inactiveCount, 0);
    assert.equal(listBody.meta.totalActiveIncome, 7500);
    assert.equal(listBody.meta.totalActiveExpense, 2400);

    // Anti-IDOR em GET, PATCH, deactivate, reactivate e DELETE.
    for (const [method, suffix, body] of [
      ["GET", "", undefined],
      ["PATCH", "", { name: "Invadido" }],
      ["PATCH", "/deactivate", undefined],
      ["PATCH", "/reactivate", undefined],
      ["DELETE", "", undefined],
    ] as const) {
      const res = await fetch(`${baseUrl}/${expenseBody.data.id}${suffix}`, {
        method,
        headers: {
          Origin: origin,
          Cookie: otherCookie,
          "x-csrf-token": csrfToken,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      assert.equal(res.status, 404);
    }

    // PATCH de edição válida.
    const patchRes = await fetch(`${baseUrl}/${expenseBody.data.id}`, {
      method: "PATCH",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: 2550,
        startDate: "2026-12-12",
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchBody = (await patchRes.json()) as { data: { amount: number; nextRunDate: string } };
    assert.equal(patchBody.data.amount, 2550);
    assert.equal(patchBody.data.nextRunDate, "2026-12-12");

    // PATCH rejeita nextRunDate posterior a endDate (400).
    const invalidNextRunRes = await fetch(`${baseUrl}/${expenseBody.data.id}`, {
      method: "PATCH",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        endDate: "2027-01-10",
        nextRunDate: "2027-01-11",
      }),
    });
    assert.equal(invalidNextRunRes.status, 400);

    // Desativar -> 200, repetir -> 409; reativar -> 200, repetir -> 409.
    const deactivateRes = await fetch(`${baseUrl}/${expenseBody.data.id}/deactivate`, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(deactivateRes.status, 200);

    const deactivateAgainRes = await fetch(`${baseUrl}/${expenseBody.data.id}/deactivate`, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(deactivateAgainRes.status, 409);

    const reactivateRes = await fetch(`${baseUrl}/${expenseBody.data.id}/reactivate`, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(reactivateRes.status, 200);

    const reactivateAgainRes = await fetch(`${baseUrl}/${expenseBody.data.id}/reactivate`, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(reactivateAgainRes.status, 409);

    // Exclusão lógica -> 204 e consulta subsequente -> 404.
    const deleteRes = await fetch(`${baseUrl}/${expenseBody.data.id}`, {
      method: "DELETE",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(deleteRes.status, 204);

    const getDeletedRes = await fetch(`${baseUrl}/${expenseBody.data.id}`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(getDeletedRes.status, 404);

    // Regressão IEEE-754: aceita valores grandes com 2 casas decimais e rejeita >2 casas.
    const largeAmountRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        name: "Aporte institucional",
        amount: 555555555555.55,
        type: TransactionType.INCOME,
        frequency: RecurringFrequency.YEARLY,
        startDate: "2026-12-01",
      }),
    });
    assert.equal(largeAmountRes.status, 201);
    const largeAmountBody = (await largeAmountRes.json()) as { data: { amount: number } };
    assert.equal(largeAmountBody.data.amount, 555555555555.55);

    const threeDecimalsRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        name: "Valor com três casas",
        amount: 1.005,
        type: TransactionType.EXPENSE,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2026-12-01",
      }),
    });
    assert.equal(threeDecimalsRes.status, 400);

    // Filtro status=CLOSED aceito na query sem erro de validação
    const closedListRes = await fetch(`${baseUrl}?status=CLOSED`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(closedListRes.status, 200);
  });
});

test("POST /api/v1/recurring-transactions/:recurringId/process-now exige CSRF/auth e retorna 201", async () => {
  const accountRepo = new HttpMemoryAccountRepository();
  const categoryRepo = new HttpMemoryCategoryRepository();
  const recurringRepo = new HttpMemoryRecurringTransactionRepository();
  const seedRule = RecurringTransaction.create({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    userId: ownerId,
    accountId: activeAccountId,
    categoryId: activeCategoryId,
    name: "Seguro residencial",
    amount: 199.9,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-20",
  });
  await recurringRepo.create(seedRule);

  const processingRepo: IRecurringProcessingRepository = {
    findDueRuleBatch: async () => [],
    processSingleRule: async () => {
      throw new Error("not used");
    },
    processRuleNow: async ({ recurringId, userId, todayDate, now }) => {
      const rule = await recurringRepo.findByIdAndUserId(recurringId, userId);
      if (!rule) {
        throw new AppError({
          status: 404,
          code: ErrorCode.NOT_FOUND,
          message: "Recorrência não encontrada.",
        });
      }
      rule.advanceAfterOccurrence("2027-01-20", now);
      return {
        recurringTransaction: rule,
        transaction: Transaction.create({
          userId,
          accountId: activeAccountId,
          categoryId: activeCategoryId,
          recurringTransactionId: rule.id,
          recurrenceOccurrenceDate: "2026-12-20",
          description: rule.name,
          amount: rule.amount,
          type: rule.type,
          status: TransactionStatus.CONFIRMED,
          transactionDate: todayDate,
          now,
        }),
        usedCategoryId: activeCategoryId,
        processedOccurrenceDate: "2026-12-20",
      };
    },
  };

  const accountsService = new AccountsService(accountRepo, noopLogger);
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const service = new RecurringTransactionsService(
    recurringRepo,
    accountsService,
    categoriesService,
    noopLogger,
    processingRepo,
  );

  const jwtProvider = new JsonWebTokenProvider(
    "jwt-secret-para-testes-http-recorrencia-12345",
    "minha-carteira-api",
  );
  const refreshRepo: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (sessionId) => {
      if (sessionId === ownerSessionId) return { id: ownerSessionId, userId: ownerId } as never;
      if (sessionId === otherSessionId) return { id: otherSessionId, userId: otherUserId } as never;
      return null;
    },
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };
  const userService = {
    findActiveUserById: async (userId: string) => ({
      id: userId,
      role: "USER",
      capabilities: [],
      status: UserStatus.ACTIVE,
    }),
  } as unknown as UserService;

  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    recurringTransactionsRouter: createRecurringTransactionsRouter(
      service,
      jwtProvider,
      refreshRepo,
      userService,
      [origin],
    ),
    allowedOrigins: [origin],
  });

  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1/recurring-transactions`;

    const ownerAccessToken = await jwtProvider.signAccessToken({
      userId: ownerId,
      sessionId: ownerSessionId,
    });
    const csrfToken = createCsrfToken();
    const ownerCookie = `${AUTH_COOKIE_NAMES.access}=${ownerAccessToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;

    const unauthRes = await fetch(`${baseUrl}/${seedRule.id}/process-now`, { method: "POST" });
    assert.equal(unauthRes.status, 401);

    const noCsrfRes = await fetch(`${baseUrl}/${seedRule.id}/process-now`, {
      method: "POST",
      headers: { Origin: origin, Cookie: ownerCookie },
    });
    assert.equal(noCsrfRes.status, 403);

    const okRes = await fetch(`${baseUrl}/${seedRule.id}/process-now`, {
      method: "POST",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(okRes.status, 201);
    const body = (await okRes.json()) as {
      data: {
        recurringTransaction: { nextRunDate: string };
        transaction: { status: string; recurringTransactionId: string; recurrenceOccurrenceDate: string };
      };
    };
    assert.equal(body.data.recurringTransaction.nextRunDate, "2027-01-20");
    assert.equal(body.data.transaction.status, "CONFIRMED");
    assert.equal(body.data.transaction.recurringTransactionId, seedRule.id);
    assert.equal(body.data.transaction.recurrenceOccurrenceDate, "2026-12-20");

    const otherToken = await jwtProvider.signAccessToken({
      userId: otherUserId,
      sessionId: otherSessionId,
    });
    const otherCookie = `${AUTH_COOKIE_NAMES.access}=${otherToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;
    const notFoundRes = await fetch(`${baseUrl}/${seedRule.id}/process-now`, {
      method: "POST",
      headers: { Origin: origin, Cookie: otherCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(notFoundRes.status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test("fluxo HTTP de recorrência TRANSFER: criação com auto-categoria, filtro OR por destino e limpeza ao editar para EXPENSE", async () => {
  await withRecurringServer(async ({ baseUrl, ownerCookie, csrfToken }) => {
    const createRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accountId: activeAccountId,
        destinationAccountId: destinationActiveAccountId,
        name: "Transferência programada",
        amount: 350,
        type: TransactionType.TRANSFER,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2027-02-10",
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      data: { id: string; destinationAccountId: string | null; categoryId: string | null };
    };
    assert.equal(createdBody.data.destinationAccountId, destinationActiveAccountId);
    assert.equal(createdBody.data.categoryId, transferDefaultCategoryId);

    const listByDest = await fetch(
      `${baseUrl}?accountId=${destinationActiveAccountId}&type=TRANSFER`,
      { headers: { Cookie: ownerCookie } },
    );
    assert.equal(listByDest.status, 200);
    const listBody = (await listByDest.json()) as { data: Array<{ id: string }> };
    assert.equal(listBody.data.length, 1);

    const patchRes = await fetch(`${baseUrl}/${createdBody.data.id}`, {
      method: "PATCH",
      headers: {
        Origin: origin,
        Cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type: TransactionType.EXPENSE }),
    });
    assert.equal(patchRes.status, 200);
    const patchedBody = (await patchRes.json()) as {
      data: { type: string; destinationAccountId: string | null };
    };
    assert.equal(patchedBody.data.type, TransactionType.EXPENSE);
    assert.equal(patchedBody.data.destinationAccountId, null);
  });
});
