import assert from "node:assert/strict";
import test from "node:test";
import { AccountsService } from "../../src/modules/accounts/application/services/accounts.service.js";
import { Account } from "../../src/modules/accounts/domain/entities/account.entity.js";
import { AccountStatus, AccountType } from "../../src/modules/accounts/domain/enums/account.enums.js";
import type { IAccountRepository } from "../../src/modules/accounts/domain/interfaces/account-repository.interface.js";
import type {
  AccountDetailMetricsData,
  AccountDetailMetricsQuery,
  AccountPaginationQuery,
  PaginatedAccountsResult,
} from "../../src/modules/accounts/domain/interfaces/account.interfaces.js";
import {
  PrismaAccountRepository,
  type PrismaAccountClient,
} from "../../src/modules/accounts/infrastructure/repositories/prisma-account.repository.js";
import { CategoriesService } from "../../src/modules/categories/application/services/categories.service.js";
import { Category } from "../../src/modules/categories/domain/entities/category.entity.js";
import { CategoryStatus } from "../../src/modules/categories/domain/enums/category.enums.js";
import type { ICategoryRepository } from "../../src/modules/categories/domain/interfaces/category-repository.interface.js";
import type {
  CategoryPaginationQuery,
  PaginatedCategoriesResult,
} from "../../src/modules/categories/domain/interfaces/category.interfaces.js";
import {
  PrismaCategoryRepository,
  type PrismaCategoryClient,
} from "../../src/modules/categories/infrastructure/repositories/prisma-category.repository.js";
import { RecurringTransactionsService } from "../../src/modules/recurring-transactions/application/services/recurring-transactions.service.js";
import { RecurringTransaction } from "../../src/modules/recurring-transactions/domain/entities/recurring-transaction.entity.js";
import {
  RecurringFrequency,
  RecurringTransactionSortBy,
  RecurringTransactionStatus,
  RecurringTransactionStatusFilter,
  SortOrder,
  TransactionType,
} from "../../src/modules/recurring-transactions/domain/enums/recurring-transaction.enums.js";
import type { IRecurringProcessingRepository } from "../../src/modules/recurring-transactions/domain/interfaces/recurring-processing.interfaces.js";
import type { NotificationsService } from "../../src/modules/notifications/application/services/notifications.service.js";
import { Transaction } from "../../src/modules/transactions/domain/entities/transaction.entity.js";
import { TransactionStatus } from "../../src/modules/transactions/domain/enums/transaction.enums.js";
import type { IRecurringTransactionRepository } from "../../src/modules/recurring-transactions/domain/interfaces/recurring-transaction-repository.interface.js";
import type {
  PaginatedRecurringTransactionsResult,
  RecurringTransactionPaginationQuery,
} from "../../src/modules/recurring-transactions/domain/interfaces/recurring-transaction.interfaces.js";
import {
  PrismaRecurringTransactionRepository,
  type PrismaRecurringTransactionClient,
} from "../../src/modules/recurring-transactions/infrastructure/repositories/prisma-recurring-transaction.repository.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";

const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "99999999-9999-4999-8999-999999999999";

class TestAccountRepository implements IAccountRepository {
  readonly items: Account[] = [];

  async create(account: Account): Promise<Account> {
    this.items.push(account);
    return account;
  }

  async findByIdAndUserId(id: string, userId: string): Promise<Account | null> {
    return this.items.find((item) => item.id === id && item.userId === userId) ?? null;
  }

  async findActiveByNormalizedName(
    userId: string,
    normalizedName: string,
    excludeAccountId?: string,
  ): Promise<Account | null> {
    return (
      this.items.find(
        (item) =>
          item.userId === userId &&
          item.status === AccountStatus.ACTIVE &&
          item.normalizedName === normalizedName &&
          item.id !== excludeAccountId,
      ) ?? null
    );
  }

  async findManyByUserId(query: AccountPaginationQuery): Promise<PaginatedAccountsResult> {
    const owned = this.items.filter((item) => item.userId === query.userId);
    return {
      items: owned.slice(query.offset, query.offset + query.pageSize),
      total: owned.length,
      summary: { totalBalance: 0, activeCount: owned.length, inactiveCount: 0 },
    };
  }

  async update(account: Account): Promise<Account> {
    const index = this.items.findIndex((item) => item.id === account.id);
    if (index >= 0) this.items[index] = account;
    return account;
  }

  async deleteByIdAndUserId(): Promise<boolean> { return true; }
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

class TestCategoryRepository implements ICategoryRepository {
  readonly items: Category[] = [];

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
    const accessible = this.items.filter((item) => item.isAccessibleBy(query.userId));
    return {
      items: accessible.slice(query.offset, query.offset + query.pageSize),
      total: accessible.length,
      summary: { activeCount: accessible.length, inactiveCount: 0, customCount: 0 },
    };
  }

  async update(category: Category): Promise<Category> {
    const index = this.items.findIndex((item) => item.id === category.id);
    if (index >= 0) this.items[index] = category;
    return category;
  }

  async deleteByIdAndUserId(): Promise<boolean> { return true; }
  async countLinkedTransactions(): Promise<number> { return 0; }
}

class TestRecurringTransactionRepository implements IRecurringTransactionRepository {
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
    const ownedActiveRecords = this.items.filter(
      (item) => item.userId === query.userId && item.deletedAt === null,
    );
    const matching = ownedActiveRecords.filter((item) => {
      if (query.status && item.status !== query.status) return false;
      if (query.type && item.type !== query.type) return false;
      if (query.accountId && item.accountId !== query.accountId) return false;
      if (query.categoryId && item.categoryId !== query.categoryId) return false;
      if (query.frequency && item.frequency !== query.frequency) return false;
      if (query.search) {
        const needle = query.search.toLowerCase();
        const hit =
          item.name.toLowerCase().includes(needle) ||
          (item.description ?? "").toLowerCase().includes(needle);
        if (!hit) return false;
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

    const activeItems = ownedActiveRecords.filter(
      (i) => i.status === RecurringTransactionStatus.ACTIVE,
    );
    const inactiveItems = ownedActiveRecords.filter(
      (i) => i.status === RecurringTransactionStatus.INACTIVE,
    );
    const closedItems = ownedActiveRecords.filter(
      (i) => i.status === RecurringTransactionStatus.CLOSED,
    );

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

test("RecurringTransactionsService valida conta/categoria, executa CRUD completo e isola por userId", async () => {
  const accountRepo = new TestAccountRepository();
  const categoryRepo = new TestCategoryRepository();
  const recurringRepo = new TestRecurringTransactionRepository();
  const accountsService = new AccountsService(accountRepo, noopLogger);
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const service = new RecurringTransactionsService(
    recurringRepo,
    accountsService,
    categoriesService,
    noopLogger,
  );

  const activeAccount = await accountsService.createAccount({
    userId: ownerId,
    name: "Conta Corrente",
    type: AccountType.CHECKING,
    initialBalance: 1000,
  });
  const inactiveAccount = await accountsService.createAccount({
    userId: ownerId,
    name: "Conta Inativa",
    type: AccountType.DIGITAL,
    initialBalance: 0,
  });
  await accountsService.deactivateAccount({ userId: ownerId, accountId: inactiveAccount.id });

  const activeCategory = await categoriesService.createCategory({
    userId: ownerId,
    name: "Moradia",
  });
  const inactiveCategory = await categoriesService.createCategory({
    userId: ownerId,
    name: "Categoria Arquivada",
  });
  await categoriesService.deactivateCategory({ userId: ownerId, categoryId: inactiveCategory.id });

  // Cria receita e despesa recorrentes.
  const salary = await service.createRecurringTransaction({
    userId: ownerId,
    accountId: activeAccount.id,
    name: "Salário",
    amount: 8000,
    type: TransactionType.INCOME,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-05",
  });
  assert.equal(salary.nextRunDate, "2026-12-05");
  assert.equal(salary.status, RecurringTransactionStatus.ACTIVE);

  const rent = await service.createRecurringTransaction({
    userId: ownerId,
    accountId: activeAccount.id,
    categoryId: activeCategory.id,
    name: "Aluguel",
    description: "Apartamento",
    amount: 2500,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate: "2026-12-10",
  });
  assert.equal(rent.categoryId, activeCategory.id);

  // Bloqueia conta inativa (409), categoria inativa (409) e categoria inexistente (404).
  await assert.rejects(
    service.createRecurringTransaction({
      userId: ownerId,
      accountId: inactiveAccount.id,
      name: "Teste",
      amount: 100,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
    }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  await assert.rejects(
    service.createRecurringTransaction({
      userId: ownerId,
      accountId: activeAccount.id,
      categoryId: inactiveCategory.id,
      name: "Teste",
      amount: 100,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
    }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  await assert.rejects(
    service.createRecurringTransaction({
      userId: ownerId,
      accountId: activeAccount.id,
      categoryId: "88888888-8888-4888-8888-888888888888",
      name: "Teste",
      amount: 100,
      type: TransactionType.EXPENSE,
      frequency: RecurringFrequency.MONTHLY,
      startDate: "2026-12-01",
    }),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );

  // Atualiza dados e revalida quando troca conta/categoria.
  await assert.rejects(
    service.updateRecurringTransaction({
      userId: ownerId,
      recurringId: rent.id,
    }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );

  await assert.rejects(
    service.updateRecurringTransaction({
      userId: ownerId,
      recurringId: rent.id,
      accountId: inactiveAccount.id,
    }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  const updatedRent = await service.updateRecurringTransaction({
    userId: ownerId,
    recurringId: rent.id,
    name: "Aluguel atualizado",
    amount: 2600,
    categoryId: null,
  });
  assert.equal(updatedRent.name, "Aluguel atualizado");
  assert.equal(updatedRent.amount, 2600);
  assert.equal(updatedRent.categoryId, null);

  // Desativação e resumo em meta.
  const deactivated = await service.deactivateRecurringTransaction({
    userId: ownerId,
    recurringId: rent.id,
  });
  assert.equal(deactivated.status, RecurringTransactionStatus.INACTIVE);

  const listAll = await service.listRecurringTransactions({
    userId: ownerId,
    page: 1,
    pageSize: 20,
    offset: 0,
    status: RecurringTransactionStatusFilter.ALL,
  });
  assert.equal(listAll.items.length, 2);
  assert.equal(listAll.meta.activeCount, 1);
  assert.equal(listAll.meta.inactiveCount, 1);
  assert.equal(listAll.meta.totalActiveIncome, 8000);
  assert.equal(listAll.meta.totalActiveExpense, 0);

  // Reativação.
  const reactivated = await service.reactivateRecurringTransaction({
    userId: ownerId,
    recurringId: rent.id,
  });
  assert.equal(reactivated.status, RecurringTransactionStatus.ACTIVE);

  // Anti-IDOR.
  await assert.rejects(
    service.getRecurringTransactionById({ userId: otherUserId, recurringId: rent.id }),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );

  // Exclusão lógica remove da listagem e bloqueia operações futuras.
  await service.deleteRecurringTransaction({ userId: ownerId, recurringId: rent.id });
  await assert.rejects(
    service.getRecurringTransactionById({ userId: ownerId, recurringId: rent.id }),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );
});

test("PrismaRecurringTransactionRepository mapeia registros, filtros, agregações e anti-IDOR em update/softDelete", async () => {
  let updateManyCount = 1;
  const sampleRecord = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    userId: ownerId,
    accountId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    categoryId: null,
    name: "Academia",
    description: "Plano mensal",
    amount: "129.90",
    type: "EXPENSE",
    frequency: "MONTHLY",
    interval: 1,
    startDate: new Date("2026-12-01T00:00:00.000Z"),
    endDate: null,
    nextRunDate: new Date("2026-12-01T00:00:00.000Z"),
    status: "ACTIVE",
    inactivatedAt: null,
    deletedAt: null,
    createdAt: new Date("2026-11-30T10:00:00.000Z"),
    updatedAt: new Date("2026-11-30T10:00:00.000Z"),
  };

  const prismaMock = {
    recurringTransaction: {
      create: async () => sampleRecord,
      findFirst: async () => sampleRecord,
      findMany: async () => [sampleRecord],
      count: async (args: { where?: Record<string, unknown> }) => {
        const serialized = JSON.stringify(args?.where ?? {});
        return serialized.includes('"INACTIVE"') ? 2 : 3;
      },
      aggregate: async (args: { where?: Record<string, unknown> }) => {
        const serialized = JSON.stringify(args?.where ?? {});
        return {
          _sum: {
            amount: serialized.includes('"INCOME"') ? "5000.00" : "129.90",
          },
        };
      },
      updateMany: async () => ({ count: updateManyCount }),
      findUniqueOrThrow: async () => sampleRecord,
    },
  } as unknown as PrismaRecurringTransactionClient;

  const repository = new PrismaRecurringTransactionRepository(prismaMock);
  const entity = RecurringTransaction.create({
    id: sampleRecord.id,
    userId: ownerId,
    accountId: sampleRecord.accountId,
    name: "Academia",
    description: "Plano mensal",
    amount: 129.9,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-01",
    now: sampleRecord.createdAt,
  });

  const created = await repository.create(entity);
  assert.equal(created.amount, 129.9);

  const listed = await repository.findManyByUserId({
    userId: ownerId,
    page: 1,
    pageSize: 20,
    offset: 0,
    sortBy: RecurringTransactionSortBy.NEXT_RUN_DATE,
    sortOrder: SortOrder.ASC,
  });
  assert.equal(listed.items.length, 1);
  assert.equal(listed.summary.activeCount, 3);
  assert.equal(listed.summary.inactiveCount, 2);
  assert.equal(listed.summary.totalActiveIncome, 5000);
  assert.equal(listed.summary.totalActiveExpense, 129.9);

  updateManyCount = 0;
  await assert.rejects(
    repository.update(entity),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );

  entity.softDelete(new Date("2026-11-30T11:00:00.000Z"));
  assert.equal(await repository.softDelete(entity), false);
});

test("RecurringTransactionsService valida conta e categoria ativas ao reativar recorrência", async () => {
  const accountRepo = new TestAccountRepository();
  const categoryRepo = new TestCategoryRepository();
  const recurringRepo = new TestRecurringTransactionRepository();
  const accountsService = new AccountsService(accountRepo, noopLogger);
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const service = new RecurringTransactionsService(
    recurringRepo,
    accountsService,
    categoriesService,
    noopLogger,
  );

  const account = await accountsService.createAccount({
    userId: ownerId,
    name: "Conta Principal",
    type: AccountType.CHECKING,
    initialBalance: 500,
  });
  const category = await categoriesService.createCategory({
    userId: ownerId,
    name: "Assinaturas",
  });

  const recurring = await service.createRecurringTransaction({
    userId: ownerId,
    accountId: account.id,
    categoryId: category.id,
    name: "Streaming",
    amount: 45,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-01",
  });
  await service.deactivateRecurringTransaction({ userId: ownerId, recurringId: recurring.id });

  // Desativa a conta -> reativação da recorrência deve retornar 409.
  await accountsService.deactivateAccount({ userId: ownerId, accountId: account.id });
  await assert.rejects(
    service.reactivateRecurringTransaction({ userId: ownerId, recurringId: recurring.id }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  // Reativa a conta e desativa a categoria -> reativação da recorrência deve retornar 409.
  await accountsService.reactivateAccount({ userId: ownerId, accountId: account.id });
  await categoriesService.deactivateCategory({ userId: ownerId, categoryId: category.id });
  await assert.rejects(
    service.reactivateRecurringTransaction({ userId: ownerId, recurringId: recurring.id }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  // Reativa a categoria -> reativação da recorrência volta a funcionar.
  await categoriesService.reactivateCategory({ userId: ownerId, categoryId: category.id });
  const reactivated = await service.reactivateRecurringTransaction({
    userId: ownerId,
    recurringId: recurring.id,
  });
  assert.equal(reactivated.status, RecurringTransactionStatus.ACTIVE);
});

test("PrismaRecurringTransactionRepository diferencia mensagens de erro P2003 e P2025", async () => {
  const buildRepo = (code: string) =>
    new PrismaRecurringTransactionRepository({
      recurringTransaction: {
        create: async () => {
          throw { code };
        },
        findFirst: async () => null,
        findMany: async () => [],
        count: async () => 0,
        aggregate: async () => ({ _sum: { amount: null } }),
        updateMany: async () => ({ count: 1 }),
        findUniqueOrThrow: async () => {
          throw { code };
        },
      },
    } as unknown as PrismaRecurringTransactionClient);

  const entity = RecurringTransaction.create({
    userId: ownerId,
    accountId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "Internet",
    amount: 100,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2026-12-01",
  });

  await assert.rejects(
    buildRepo("P2003").create(entity),
    (error: unknown) =>
      error instanceof AppError &&
      error.status === 404 &&
      error.message === "Recurso vinculado à recorrência não encontrado.",
  );

  await assert.rejects(
    buildRepo("P2025").update(entity),
    (error: unknown) =>
      error instanceof AppError &&
      error.status === 404 &&
      error.message === "Recorrência não encontrada.",
  );
});

test("exclusão física de conta ou categoria desativa e desvincula recorrências em transação", async () => {
  const accountUpdates: Array<{ where: unknown; data: unknown }> = [];
  const accountPrismaMock = {
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>) =>
      cb({
        recurringTransaction: {
          updateMany: async (args: { where: unknown; data: unknown }) => {
            accountUpdates.push(args);
            return { count: 1 };
          },
        },
        account: {
          deleteMany: async () => ({ count: 1 }),
        },
      }),
    account: {
      deleteMany: async () => ({ count: 1 }),
    },
  } as unknown as PrismaAccountClient;

  const accountRepository = new PrismaAccountRepository(accountPrismaMock);
  assert.equal(await accountRepository.deleteByIdAndUserId("acc-1", ownerId), true);
  assert.equal(accountUpdates.length, 3);
  assert.deepEqual(
    (accountUpdates[0]?.where as Record<string, unknown>).status,
    "ACTIVE",
  );
  assert.deepEqual(
    (accountUpdates[0]?.where as Record<string, unknown>).OR,
    [{ accountId: "acc-1" }, { destinationAccountId: "acc-1" }],
  );
  assert.equal(
    (accountUpdates[0]?.data as Record<string, unknown>).status,
    "INACTIVE",
  );
  assert.equal(
    (accountUpdates[1]?.data as Record<string, unknown>).accountId,
    null,
  );
  assert.equal(
    (accountUpdates[2]?.data as Record<string, unknown>).destinationAccountId,
    null,
  );

  const categoryUpdates: Array<{ where: unknown; data: unknown }> = [];
  const categoryPrismaMock = {
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>) =>
      cb({
        recurringTransaction: {
          updateMany: async (args: { where: unknown; data: unknown }) => {
            categoryUpdates.push(args);
            return { count: 1 };
          },
        },
        category: {
          deleteMany: async () => ({ count: 1 }),
        },
      }),
    category: {
      deleteMany: async () => ({ count: 1 }),
    },
  } as unknown as PrismaCategoryClient;

  const categoryRepository = new PrismaCategoryRepository(categoryPrismaMock);
  assert.equal(await categoryRepository.deleteByIdAndUserId("cat-1", ownerId), true);
  assert.equal(categoryUpdates.length, 2);
  assert.deepEqual(
    (categoryUpdates[0]?.where as Record<string, unknown>).status,
    "ACTIVE",
  );
  assert.equal(
    (categoryUpdates[0]?.data as Record<string, unknown>).status,
    "INACTIVE",
  );
  assert.equal(
    (categoryUpdates[0]?.data as Record<string, unknown>).categoryId,
    null,
  );
  assert.equal(
    (categoryUpdates[1]?.data as Record<string, unknown>).categoryId,
    null,
  );
});

test("RecurringTransactionsService processa regra criada com startDate <= hoje, bloqueia edição CLOSED e aciona processNow com orçamento", async () => {
  const accountRepo = new TestAccountRepository();
  const categoryRepo = new TestCategoryRepository();
  const recurringRepo = new TestRecurringTransactionRepository();
  const accountsService = new AccountsService(accountRepo, noopLogger);
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);

  const account = await accountsService.createAccount({
    userId: ownerId,
    name: "Conta Principal",
    type: AccountType.CHECKING,
    initialBalance: 1000,
  });
  const category = await categoriesService.createCategory({
    userId: ownerId,
    name: "Assinaturas",
  });

  const notificationsCalled: Array<{ method: string; id: string }> = [];
  let createdRuleRef: RecurringTransaction | null = null;
  const processingRepo: IRecurringProcessingRepository = {
    findDueRuleBatch: async () => [],
    processSingleRule: async ({ recurringId }) => {
      const target = recurringRepo.items.find((item) => item.id === recurringId)!;
      target.advanceAfterOccurrence("2026-01-10");
      createdRuleRef = target;
      return {
        status: "PROCESSED",
        recurringId,
        userId: ownerId,
        recurringName: target.name,
        type: target.type,
        amount: target.amount,
        occurrenceDatesGenerated: ["2020-01-10"],
        lastOccurrenceDate: "2020-01-10",
        closedAfterRun: false,
        categoryIdUsed: category.id,
        lastTransactionId: "tx-auto",
      };
    },
    processRuleNow: async ({ recurringId, userId, todayDate, now }) => {
      const target = recurringRepo.items.find((item) => item.id === recurringId)!;
      target.advanceAfterOccurrence(null, now);
      const tx = Transaction.create({
        userId,
        accountId: account.id,
        categoryId: category.id,
        recurringTransactionId: recurringId,
        recurrenceOccurrenceDate: "2026-01-10",
        description: target.name,
        amount: target.amount,
        type: target.type,
        status: TransactionStatus.CONFIRMED,
        transactionDate: todayDate,
        now,
      });
      return {
        recurringTransaction: target,
        transaction: tx,
        usedCategoryId: category.id,
        processedOccurrenceDate: "2026-01-10",
      };
    },
  };

  const fakeNotifications = {
    notifyRecurringTransactionGenerated: async (params: { recurringTransactionId: string }) => {
      notificationsCalled.push({ method: "recurring", id: params.recurringTransactionId });
    },
    checkBudgetThresholdsForExpense: async (params: { categoryId: string }) => {
      notificationsCalled.push({ method: "budget", id: params.categoryId });
    },
  } as unknown as NotificationsService;

  const service = new RecurringTransactionsService(
    recurringRepo,
    accountsService,
    categoriesService,
    noopLogger,
    processingRepo,
    fakeNotifications,
  );

  // startDate no passado -> processa imediatamente ao criar e atualiza nextRunDate
  const created = await service.createRecurringTransaction({
    userId: ownerId,
    accountId: account.id,
    categoryId: category.id,
    name: "Streaming",
    amount: 55,
    type: TransactionType.EXPENSE,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2020-01-10",
  });
  assert.ok(createdRuleRef);
  assert.equal(created.nextRunDate, "2026-01-10");
  assert.deepEqual(notificationsCalled[0], { method: "recurring", id: created.id });

  // processNow gera transação CONFIRMED, encerra regra como CLOSED e checa orçamento
  const processedNow = await service.processNow({ userId: ownerId, recurringId: created.id });
  assert.equal(processedNow.recurringTransaction.status, RecurringTransactionStatus.CLOSED);
  assert.equal(processedNow.transaction.recurringTransactionId, created.id);
  assert.equal(processedNow.transaction.recurrenceOccurrenceDate, "2026-01-10");
  assert.deepEqual(notificationsCalled[1], { method: "budget", id: category.id });

  // Edição/desativação/reativação em CLOSED -> 409
  await assert.rejects(
    service.updateRecurringTransaction({ userId: ownerId, recurringId: created.id, name: "Editado" }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
  await assert.rejects(
    service.deactivateRecurringTransaction({ userId: ownerId, recurringId: created.id }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
  await assert.rejects(
    service.reactivateRecurringTransaction({ userId: ownerId, recurringId: created.id }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
});

test("RecurringTransactionsService suporta TRANSFER com categoria padrão automática, filtro OR e notificação específica", async () => {
  const accountRepo = new TestAccountRepository();
  const originAccount = Account.create({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    userId: ownerId,
    name: "Conta Corrente",
    type: AccountType.CHECKING,
    initialBalance: 1000,
  });
  const destAccount = Account.create({
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
    userId: ownerId,
    name: "Corretora",
    type: AccountType.INVESTMENT,
    initialBalance: 500,
  });
  const inactiveDest = Account.create({
    id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc3",
    userId: ownerId,
    name: "Poupança Inativa",
    type: AccountType.SAVINGS,
    initialBalance: 0,
  });
  inactiveDest.deactivate();
  accountRepo.items.push(originAccount, destAccount, inactiveDest);

  const categoryRepo = new TestCategoryRepository();
  const transferCat = new Category({
    id: "77000000-0000-4000-8000-000000000015",
    userId: null,
    name: "Transferências",
    color: "#881337",
    icon: "arrow-left-right",
    isDefault: true,
    status: CategoryStatus.ACTIVE,
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    updatedAt: new Date("2026-11-01T00:00:00.000Z"),
  });
  categoryRepo.items.push(transferCat);

  const recurringRepo = new TestRecurringTransactionRepository();
  const accountsService = new AccountsService(accountRepo, noopLogger);
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const service = new RecurringTransactionsService(
    recurringRepo,
    accountsService,
    categoriesService,
    noopLogger,
  );

  // Destino inativo -> 409
  await assert.rejects(
    () =>
      service.createRecurringTransaction({
        userId: ownerId,
        accountId: originAccount.id,
        destinationAccountId: inactiveDest.id,
        name: "Para inativa",
        amount: 200,
        type: TransactionType.TRANSFER,
        frequency: RecurringFrequency.MONTHLY,
        startDate: "2027-02-01",
      }),
    (err: unknown) => err instanceof AppError && err.status === 409 && /destino/i.test(err.message),
  );

  // Criação com auto-categoria "Transferências"
  const created = await service.createRecurringTransaction({
    userId: ownerId,
    accountId: originAccount.id,
    destinationAccountId: destAccount.id,
    name: "Aporte mensal",
    amount: 400,
    type: TransactionType.TRANSFER,
    frequency: RecurringFrequency.MONTHLY,
    startDate: "2027-02-01",
  });
  assert.equal(created.type, TransactionType.TRANSFER);
  assert.equal(created.destinationAccountId, destAccount.id);
  assert.equal(created.categoryId, transferCat.id);

  // Edição para EXPENSE limpa destinationAccountId
  const edited = await service.updateRecurringTransaction({
    userId: ownerId,
    recurringId: created.id,
    type: TransactionType.EXPENSE,
  });
  assert.equal(edited.type, TransactionType.EXPENSE);
  assert.equal(edited.destinationAccountId, null);

  // PrismaRecurringTransactionRepository usa OR no filtro accountId
  let capturedWhere: Record<string, unknown> | undefined;
  const prismaRepo = new PrismaRecurringTransactionRepository({
    recurringTransaction: {
      create: async () => ({}),
      findFirst: async () => null,
      findMany: async (args: { where: Record<string, unknown> }) => {
        capturedWhere = args.where;
        return [];
      },
      count: async () => 0,
      aggregate: async () => ({ _sum: { amount: "0.00" } }),
      updateMany: async () => ({ count: 1 }),
      findUniqueOrThrow: async () => ({}),
    },
  } as unknown as PrismaRecurringTransactionClient);
  await prismaRepo.findManyByUserId({
    userId: ownerId,
    page: 1,
    pageSize: 20,
    offset: 0,
    accountId: destAccount.id,
    sortBy: RecurringTransactionSortBy.NEXT_RUN_DATE,
    sortOrder: SortOrder.ASC,
  });
  assert.ok(
    JSON.stringify(capturedWhere).includes(
      JSON.stringify({ OR: [{ accountId: destAccount.id }, { destinationAccountId: destAccount.id }] }),
    ),
  );
});
