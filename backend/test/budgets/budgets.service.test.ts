import assert from "node:assert/strict";
import test from "node:test";
import {
  BudgetsService,
  Budget,
  BudgetAlertStatus,
  BudgetSortBy,
  PrismaBudgetRepository,
  SortOrder,
  calculateBudgetMetrics,
  computeMonthSummary,
  sortBudgetEntries,
  type BudgetListQuery,
  type BudgetWithUsage,
  type IBudgetRepository,
  type PaginatedBudgetsResult,
  type PrismaBudgetClient,
} from "../../src/modules/budgets/index.js";
import {
  CategoriesService,
  Category,
  CategoryStatus,
  type CategoryPaginationQuery,
  type ICategoryRepository,
  type PaginatedCategoriesResult,
} from "../../src/modules/categories/index.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError } from "../../src/shared/presentation/http/app-error.js";

const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "99999999-9999-4999-8999-999999999999";

class TestCategoryRepository implements ICategoryRepository {
  readonly items: Category[] = [];

  async create(category: Category): Promise<Category> {
    this.items.push(category);
    return category;
  }
  async findAccessibleById(id: string, userId: string): Promise<Category | null> {
    return this.items.find((item) => item.id === id && item.isAccessibleBy(userId)) ?? null;
  }
  async findByNormalizedNameForUser(): Promise<Category | null> {
    return null;
  }
  async findManyAccessibleByUserId(query: CategoryPaginationQuery): Promise<PaginatedCategoriesResult> {
    const accessible = this.items.filter((item) => item.isAccessibleBy(query.userId));
    return {
      items: accessible.slice(query.offset, query.offset + query.pageSize),
      total: accessible.length,
      summary: { activeCount: accessible.length, inactiveCount: 0, customCount: accessible.length },
    };
  }
  async update(category: Category): Promise<Category> {
    const idx = this.items.findIndex((item) => item.id === category.id);
    if (idx >= 0) this.items[idx] = category;
    return category;
  }
  async deleteByIdAndUserId(): Promise<boolean> {
    return true;
  }
  async countLinkedTransactions(): Promise<number> {
    return 0;
  }
}

class InMemoryBudgetRepository implements IBudgetRepository {
  readonly items: Budget[] = [];
  readonly expenses = new Map<string, { confirmed: number; pending: number }>();

  constructor(private readonly categories: TestCategoryRepository) {}

  setExpense(categoryId: string, year: number, month: number, confirmed: number, pending = 0) {
    this.expenses.set(`${categoryId}:${year}:${month}`, { confirmed, pending });
  }

  private hydrate(budget: Budget): BudgetWithUsage {
    const category = this.categories.items.find((item) => item.id === budget.categoryId);
    const snapshot = category
      ? {
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
          status: category.status,
          isDefault: category.isDefault,
        }
      : {
          id: budget.categoryId,
          name: "Categoria",
          color: null,
          icon: null,
          status: CategoryStatus.ACTIVE,
          isDefault: false,
        };
    const expense = this.expenses.get(`${budget.categoryId}:${budget.year}:${budget.month}`) ?? {
      confirmed: 0,
      pending: 0,
    };
    const metrics = calculateBudgetMetrics(budget.limitAmount, expense.confirmed, expense.pending);
    return { budget, category: snapshot, metrics };
  }

  async create(budget: Budget): Promise<BudgetWithUsage> {
    this.items.push(budget);
    return this.hydrate(budget);
  }

  async createMany(budgets: Budget[]): Promise<BudgetWithUsage[]> {
    this.items.push(...budgets);
    return budgets.map((item) => this.hydrate(item));
  }

  async findByIdAndUserId(id: string, userId: string): Promise<BudgetWithUsage | null> {
    const found = this.items.find((item) => item.id === id && item.userId === userId);
    return found ? this.hydrate(found) : null;
  }

  async findByUserCategoryAndCompetence(
    userId: string,
    categoryId: string,
    year: number,
    month: number,
  ): Promise<Budget | null> {
    return (
      this.items.find(
        (item) =>
          item.userId === userId &&
          item.categoryId === categoryId &&
          item.year === year &&
          item.month === month,
      ) ?? null
    );
  }

  async findAllByUserAndCompetence(
    userId: string,
    year: number,
    month: number,
  ): Promise<BudgetWithUsage[]> {
    return this.items
      .filter((item) => item.userId === userId && item.year === year && item.month === month)
      .map((item) => this.hydrate(item));
  }

  async findManyByUserId(query: BudgetListQuery): Promise<PaginatedBudgetsResult> {
    const allInMonth = await this.findAllByUserAndCompetence(query.userId, query.year, query.month);
    const summary = computeMonthSummary(query.year, query.month, allInMonth);
    const needle = query.search?.trim().toLowerCase();
    const filtered = allInMonth.filter((entry) => {
      if (query.alertStatus && entry.metrics.alertStatus !== query.alertStatus) return false;
      if (needle) {
        const hit =
          entry.category.name.toLowerCase().includes(needle) ||
          (entry.budget.notes ?? "").toLowerCase().includes(needle);
        if (!hit) return false;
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
    const idx = this.items.findIndex(
      (item) => item.id === budget.id && item.userId === budget.userId,
    );
    if (idx < 0) throw new Error("Not found");
    this.items[idx] = budget;
    return this.hydrate(budget);
  }

  async deleteByIdAndUserId(id: string, userId: string): Promise<boolean> {
    const idx = this.items.findIndex((item) => item.id === id && item.userId === userId);
    if (idx < 0) return false;
    this.items.splice(idx, 1);
    return true;
  }

  async autoRenewEligibleBudgetsForUser(): Promise<{
    createdCount: number;
    markedSourceCount: number;
  }> {
    return { createdCount: 0, markedSourceCount: 0 };
  }

  async findActiveUserIdsWithPendingAutoRenewal(): Promise<string[]> {
    return [];
  }
}

test("BudgetsService executa CRUD, valida categoria ativa/duplicidade, copia mês anterior e isola por userId", async () => {
  const categoryRepo = new TestCategoryRepository();
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const budgetRepo = new InMemoryBudgetRepository(categoryRepo);
  const service = new BudgetsService(budgetRepo, categoriesService, noopLogger);

  const food = await categoriesService.createCategory({ userId: ownerId, name: "Alimentação" });
  const leisure = await categoriesService.createCategory({ userId: ownerId, name: "Lazer" });
  const archived = await categoriesService.createCategory({ userId: ownerId, name: "Arquivada" });
  await categoriesService.deactivateCategory({ userId: ownerId, categoryId: archived.id });

  // Bloqueia categoria inativa (409) e inexistente (404).
  await assert.rejects(
    service.createBudget({
      userId: ownerId,
      categoryId: archived.id,
      year: 2026,
      month: 12,
      limitAmount: 500,
    }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  await assert.rejects(
    service.createBudget({
      userId: ownerId,
      categoryId: "88888888-8888-4888-8888-888888888888",
      year: 2026,
      month: 12,
      limitAmount: 500,
    }),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );

  budgetRepo.setExpense(food.id, 2026, 12, 900, 150);
  budgetRepo.setExpense(leisure.id, 2026, 12, 450, 0);

  const foodBudget = await service.createBudget({
    userId: ownerId,
    categoryId: food.id,
    year: 2026,
    month: 12,
    limitAmount: 1000,
    notes: "Supermercado",
  });
  assert.equal(foodBudget.spentAmount, 900);
  assert.equal(foodBudget.pendingAmount, 150);
  assert.equal(foodBudget.remainingAmount, 100);
  assert.equal(foodBudget.usagePercentage, 90);
  assert.equal(foodBudget.alertStatus, BudgetAlertStatus.WARNING);

  // Bloqueia duplicidade na mesma competência (409).
  await assert.rejects(
    service.createBudget({
      userId: ownerId,
      categoryId: food.id,
      year: 2026,
      month: 12,
      limitAmount: 1200,
    }),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );

  await service.createBudget({
    userId: ownerId,
    categoryId: leisure.id,
    year: 2026,
    month: 12,
    limitAmount: 400,
  });

  // Listagem com resumo mensal consolidado.
  const list = await service.listBudgets({
    userId: ownerId,
    year: 2026,
    month: 12,
    page: 1,
    pageSize: 20,
    offset: 0,
    sortBy: BudgetSortBy.USAGE_PERCENTAGE,
    sortOrder: SortOrder.DESC,
  });
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0]?.category.name, "Lazer"); // 112.5% vem antes de 90%
  assert.equal(list.meta.totalLimit, 1400);
  assert.equal(list.meta.totalSpent, 1350);
  assert.equal(list.meta.totalPending, 150);
  assert.equal(list.meta.warningCount, 1);
  assert.equal(list.meta.exceededCount, 1);

  // Cópia para 01/2027 (virada de ano): desativa Lazer e pré-cria Alimentação? Primeiro testa pré-criação + inativa.
  await categoriesService.deactivateCategory({ userId: ownerId, categoryId: leisure.id });
  const preExistingJan = await service.createBudget({
    userId: ownerId,
    categoryId: food.id,
    year: 2027,
    month: 1,
    limitAmount: 1300,
  });
  const copySkipped = await service.copyPreviousMonthBudgets({
    userId: ownerId,
    year: 2027,
    month: 1,
  });
  assert.equal(copySkipped.sourceYear, 2026);
  assert.equal(copySkipped.sourceMonth, 12);
  assert.equal(copySkipped.copiedCount, 0);
  assert.equal(copySkipped.skippedCount, 2); // food já existia e leisure está inativa

  // Reativa Lazer e copia novamente: apenas Lazer deve ser copiada sem sobrescrever Alimentação (1300).
  await categoriesService.reactivateCategory({ userId: ownerId, categoryId: leisure.id });
  const copyOne = await service.copyPreviousMonthBudgets({
    userId: ownerId,
    year: 2027,
    month: 1,
  });
  assert.equal(copyOne.copiedCount, 1);
  assert.equal(copyOne.skippedCount, 1);
  assert.equal(copyOne.items[0]?.categoryId, leisure.id);
  const janFood = await service.getBudgetById({ userId: ownerId, budgetId: preExistingJan.id });
  assert.equal(janFood.limitAmount, 1300);

  // Edição (apenas limitAmount e notes) + erro 400 sem campos.
  await assert.rejects(
    service.updateBudget({ userId: ownerId, budgetId: foodBudget.id }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );
  const updated = await service.updateBudget({
    userId: ownerId,
    budgetId: foodBudget.id,
    limitAmount: 1200,
    notes: "Novo limite",
  });
  assert.equal(updated.limitAmount, 1200);
  assert.equal(updated.usagePercentage, 75);
  assert.equal(updated.alertStatus, BudgetAlertStatus.ON_TRACK);

  // Anti-IDOR.
  await assert.rejects(
    service.getBudgetById({ userId: otherUserId, budgetId: foodBudget.id }),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );

  // Exclusão física.
  await service.deleteBudget({ userId: ownerId, budgetId: foodBudget.id });
  await assert.rejects(
    service.getBudgetById({ userId: ownerId, budgetId: foodBudget.id }),
    (error: unknown) => error instanceof AppError && error.status === 404,
  );
});

test("PrismaBudgetRepository agrega transações via groupBy e mapeia erros P2002/P2003/P2025", async () => {
  const catId = "33333333-3333-4333-8333-333333333333";
  const record = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    userId: ownerId,
    categoryId: catId,
    year: 2026,
    month: 12,
    limitAmount: "1000.00",
    notes: "Mercado",
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
    category: {
      id: catId,
      name: "Alimentação",
      color: "#16A34A",
      icon: "utensils",
      status: "ACTIVE",
      isDefault: true,
    },
  };

  let groupByCalls = 0;
  const prismaMock = {
    budget: {
      create: async () => record,
      createMany: async () => ({ count: 1 }),
      findFirst: async () => record,
      findMany: async () => [record],
      updateMany: async () => ({ count: 1 }),
      findUniqueOrThrow: async () => record,
      deleteMany: async () => ({ count: 1 }),
    },
    transaction: {
      groupBy: async () => {
        groupByCalls += 1;
        return [
          { categoryId: catId, status: "CONFIRMED", _sum: { amount: "820.50" } },
          { categoryId: catId, status: "PENDING", _sum: { amount: "120.00" } },
        ];
      },
    },
  } as unknown as PrismaBudgetClient;

  const repository = new PrismaBudgetRepository(prismaMock);
  const listed = await repository.findManyByUserId({
    userId: ownerId,
    year: 2026,
    month: 12,
    page: 1,
    pageSize: 20,
    offset: 0,
    sortBy: BudgetSortBy.USAGE_PERCENTAGE,
    sortOrder: SortOrder.DESC,
  });

  assert.equal(groupByCalls, 1);
  assert.equal(listed.items[0]?.metrics.spentAmount, 820.5);
  assert.equal(listed.items[0]?.metrics.pendingAmount, 120);
  assert.equal(listed.items[0]?.metrics.alertStatus, BudgetAlertStatus.WARNING);

  const buildErrorRepo = (code: string) =>
    new PrismaBudgetRepository({
      budget: {
        create: async () => { throw { code }; },
        createMany: async () => ({ count: 0 }),
        findFirst: async () => null,
        findMany: async () => [],
        updateMany: async () => ({ count: 1 }),
        findUniqueOrThrow: async () => { throw { code }; },
        deleteMany: async () => ({ count: 0 }),
      },
    } as unknown as PrismaBudgetClient);

  const sampleEntity = Budget.create({
    id: record.id,
    userId: ownerId,
    categoryId: catId,
    year: 2026,
    month: 12,
    limitAmount: 1000,
  });

  await assert.rejects(
    buildErrorRepo("P2002").create(sampleEntity),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
  await assert.rejects(
    buildErrorRepo("P2003").create(sampleEntity),
    (err: unknown) => err instanceof AppError && err.status === 404 && /Categoria/.test(err.message),
  );
  await assert.rejects(
    buildErrorRepo("P2025").update(sampleEntity),
    (err: unknown) => err instanceof AppError && err.status === 404 && /Orçamento/.test(err.message),
  );
});

test("copyPreviousMonthBudgets contabiliza duplicatas ignoradas sob concorrência e listBudgets usa competência padrão em UTC", async () => {
  const categoryRepo = new TestCategoryRepository();
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const food = await categoriesService.createCategory({ userId: ownerId, name: "Alimentação" });
  const transport = await categoriesService.createCategory({ userId: ownerId, name: "Transporte" });

  const baseRepo = new InMemoryBudgetRepository(categoryRepo);
  // Simula cenário de concorrência em que createMany ignora 1 de 2 registros via skipDuplicates.
  const concurrentRepo: IBudgetRepository = {
    create: (b) => baseRepo.create(b),
    createMany: async (budgets) => baseRepo.createMany(budgets.slice(0, 1)),
    findByIdAndUserId: (id, u) => baseRepo.findByIdAndUserId(id, u),
    findByUserCategoryAndCompetence: (u, c, y, m) =>
      baseRepo.findByUserCategoryAndCompetence(u, c, y, m),
    findAllByUserAndCompetence: (u, y, m) => baseRepo.findAllByUserAndCompetence(u, y, m),
    findManyByUserId: (q) => baseRepo.findManyByUserId(q),
    update: (b) => baseRepo.update(b),
    deleteByIdAndUserId: (id, u) => baseRepo.deleteByIdAndUserId(id, u),
    autoRenewEligibleBudgetsForUser: () => baseRepo.autoRenewEligibleBudgetsForUser(),
    findActiveUserIdsWithPendingAutoRenewal: () =>
      baseRepo.findActiveUserIdsWithPendingAutoRenewal(),
  };

  const service = new BudgetsService(concurrentRepo, categoriesService, noopLogger);
  await service.createBudget({
    userId: ownerId,
    categoryId: food.id,
    year: 2026,
    month: 12,
    limitAmount: 1000,
  });
  await service.createBudget({
    userId: ownerId,
    categoryId: transport.id,
    year: 2026,
    month: 12,
    limitAmount: 400,
  });

  const copied = await service.copyPreviousMonthBudgets({
    userId: ownerId,
    year: 2027,
    month: 1,
  });
  assert.equal(copied.copiedCount, 1);
  assert.equal(copied.skippedCount, 1);
  assert.equal(copied.copiedCount + copied.skippedCount, 2);

  // Sem year/month na query, listBudgets resolve competência padrão em UTC.
  const now = new Date();
  const defaultList = await service.listBudgets({
    userId: ownerId,
    page: 1,
    pageSize: 20,
    offset: 0,
  });
  assert.equal(defaultList.meta.year, now.getUTCFullYear());
  assert.equal(defaultList.meta.month, now.getUTCMonth() + 1);
});

test("PrismaBudgetRepository filtra estritamente type = EXPENSE para não computar TRANSFER em orçamentos", async () => {
  const catId = "77000000-0000-4000-8000-000000000015";
  let capturedGroupByWhere: Record<string, unknown> | undefined;

  const prismaMock = {
    budget: {
      findMany: async () => [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          userId: ownerId,
          categoryId: catId,
          year: 2026,
          month: 12,
          limitAmount: "1000.00",
          notes: null,
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
          updatedAt: new Date("2026-12-01T00:00:00.000Z"),
          category: {
            id: catId,
            name: "Transferências",
            color: "#881337",
            icon: "arrow-left-right",
            status: "ACTIVE",
            isDefault: true,
          },
        },
      ],
    },
    transaction: {
      groupBy: async (args: { where: Record<string, unknown> }) => {
        capturedGroupByWhere = args.where;
        return [];
      },
    },
  } as unknown as PrismaBudgetClient;

  const repository = new PrismaBudgetRepository(prismaMock);
  const result = await repository.findManyByUserId({
    userId: ownerId,
    year: 2026,
    month: 12,
    page: 1,
    pageSize: 20,
    offset: 0,
    sortBy: BudgetSortBy.USAGE_PERCENTAGE,
    sortOrder: SortOrder.DESC,
  });

  assert.equal(capturedGroupByWhere?.type, "EXPENSE");
  assert.equal(result.items[0]?.metrics.spentAmount, 0);
});

test("BudgetsService persiste autoRenew em create/update/copyPrevious e tolera falha no fallback sob demanda", async () => {
  const categoryRepo = new TestCategoryRepository();
  const categoriesService = new CategoriesService(categoryRepo, noopLogger);
  const food = await categoriesService.createCategory({ userId: ownerId, name: "Alimentação" });
  const leisure = await categoriesService.createCategory({ userId: ownerId, name: "Lazer" });
  const budgetRepo = new InMemoryBudgetRepository(categoryRepo);

  let loggedFallbackError = false;
  const service = new BudgetsService(
    budgetRepo,
    categoriesService,
    {
      ...noopLogger,
      error: () => {
        loggedFallbackError = true;
      },
    },
    {
      renewForUserIfCurrentCompetence: async () => {
        throw new Error("Erro transitório na renovação");
      },
    },
  );

  const createdAuto = await service.createBudget({
    userId: ownerId,
    categoryId: food.id,
    year: 2026,
    month: 11,
    limitAmount: 1000,
    autoRenew: true,
  });
  assert.equal(createdAuto.autoRenew, true);

  const createdDefault = await service.createBudget({
    userId: ownerId,
    categoryId: leisure.id,
    year: 2026,
    month: 11,
    limitAmount: 500,
  });
  assert.equal(createdDefault.autoRenew, false);

  // PATCH alterando apenas autoRenew deve funcionar sem exigir limitAmount ou notes.
  const toggled = await service.updateBudget({
    userId: ownerId,
    budgetId: createdDefault.id,
    autoRenew: true,
  });
  assert.equal(toggled.autoRenew, true);
  assert.equal(toggled.limitAmount, 500);

  // copyPreviousMonthBudgets preserva autoRenew dos orçamentos copiados.
  const copied = await service.copyPreviousMonthBudgets({
    userId: ownerId,
    year: 2026,
    month: 12,
  });
  assert.equal(copied.copiedCount, 2);
  assert.equal(copied.items.every((item) => item.autoRenew === true), true);

  // Falha no fallback sob demanda não deve quebrar a listagem de orçamentos.
  const listed = await service.listBudgets({
    userId: ownerId,
    year: 2026,
    month: 12,
    page: 1,
    pageSize: 20,
    offset: 0,
  });
  assert.equal(loggedFallbackError, true);
  assert.equal(listed.items.length, 2);
});
