import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { Router } from "express";
import { createApp } from "../../src/app/app.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import {
  Budget,
  BudgetAlertStatus,
  BudgetsService,
  calculateBudgetMetrics,
  computeMonthSummary,
  createBudgetsRouter,
  sortBudgetEntries,
  type BudgetListQuery,
  type BudgetWithUsage,
  type IBudgetRepository,
  type PaginatedBudgetsResult,
} from "../../src/modules/budgets/index.js";
import {
  CategoriesService,
  Category,
  CategoryStatus,
  type CategoryPaginationQuery,
  type ICategoryRepository,
  type PaginatedCategoriesResult,
} from "../../src/modules/categories/index.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

const origin = "https://carteira.example";
const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const ownerSessionId = "33333333-3333-4333-8333-333333333333";
const otherSessionId = "44444444-4444-4444-8444-444444444444";
const activeCategoryId = "55555555-5555-4555-8555-555555555555";
const inactiveCategoryId = "66666666-6666-4666-8666-666666666666";

class HttpMemoryCategoryRepository implements ICategoryRepository {
  readonly items: Category[] = [
    new Category({
      id: activeCategoryId,
      userId: null,
      name: "Alimentação",
      color: "#16A34A",
      icon: "utensils",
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
  async findManyAccessibleByUserId(query: CategoryPaginationQuery): Promise<PaginatedCategoriesResult> {
    return { items: [], total: 0, summary: { activeCount: 0, inactiveCount: 0, customCount: 0 } };
  }
  async update(category: Category): Promise<Category> { return category; }
  async deleteByIdAndUserId(): Promise<boolean> { return false; }
  async countLinkedTransactions(): Promise<number> { return 0; }
}

class HttpMemoryBudgetRepository implements IBudgetRepository {
  readonly items: Budget[] = [];

  constructor(private readonly categories: HttpMemoryCategoryRepository) {}

  private hydrate(budget: Budget): BudgetWithUsage {
    const cat = this.categories.items.find((item) => item.id === budget.categoryId)!;
    const confirmed = budget.year === 2026 && budget.month === 12 ? 850 : 0;
    const pending = budget.year === 2026 && budget.month === 12 ? 120 : 0;
    return {
      budget,
      category: {
        id: cat.id,
        name: cat.name,
        color: cat.color,
        icon: cat.icon,
        status: cat.status,
        isDefault: cat.isDefault,
      },
      metrics: calculateBudgetMetrics(budget.limitAmount, confirmed, pending),
    };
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
  async findAllByUserAndCompetence(userId: string, year: number, month: number): Promise<BudgetWithUsage[]> {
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
    const idx = this.items.findIndex((item) => item.id === budget.id && item.userId === budget.userId);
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

async function withBudgetsServer(
  run: (ctx: {
    baseUrl: string;
    ownerCookie: string;
    otherCookie: string;
    csrfToken: string;
  }) => Promise<void>,
): Promise<void> {
  const categoriesRepo = new HttpMemoryCategoryRepository();
  const budgetsRepo = new HttpMemoryBudgetRepository(categoriesRepo);
  const categoriesService = new CategoriesService(categoriesRepo, noopLogger);
  const budgetsService = new BudgetsService(budgetsRepo, categoriesService, noopLogger);

  const jwtProvider = new JsonWebTokenProvider("segredo-budgets-http-teste", "minha-carteira-api");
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

  const budgetsRouter = createBudgetsRouter(
    budgetsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    [origin],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    budgetsRouter,
    allowedOrigins: [origin],
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;

  try {
    await run({
      baseUrl: `http://127.0.0.1:${address.port}/api/v1/budgets`,
      ownerCookie: `${AUTH_COOKIE_NAMES.access}=${ownerToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      otherCookie: `${AUTH_COOKIE_NAMES.access}=${otherToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      csrfToken,
    });
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("rotas /api/v1/budgets exigem autenticação (401) e CSRF nas mutações (403)", async () => {
  await withBudgetsServer(async ({ baseUrl, ownerCookie }) => {
    const unauth = await fetch(baseUrl);
    assert.equal(unauth.status, 401);

    const noCsrf = await fetch(baseUrl, {
      method: "POST",
      headers: { Origin: origin, Cookie: ownerCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId: activeCategoryId,
        year: 2026,
        month: 12,
        limitAmount: 1000,
      }),
    });
    assert.equal(noCsrf.status, 403);
  });
});

test("fluxo completo HTTP de /api/v1/budgets: CRUD, copy-previous, .strict() e anti-IDOR", async () => {
  await withBudgetsServer(async ({ baseUrl, ownerCookie, otherCookie, csrfToken }) => {
    const headers = {
      Origin: origin,
      Cookie: ownerCookie,
      "x-csrf-token": csrfToken,
      "Content-Type": "application/json",
    };

    // Query desconhecida -> 400
    assert.equal((await fetch(`${baseUrl}?foo=bar`, { headers: { Cookie: ownerCookie } })).status, 400);

    // Categoria inativa -> 409
    const inactiveRes = await fetch(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        categoryId: inactiveCategoryId,
        year: 2026,
        month: 12,
        limitAmount: 500,
      }),
    });
    assert.equal(inactiveRes.status, 409);

    // Cria orçamento em 12/2026 -> 201 com métricas calculadas (850/1000 = 85% WARNING, 120 pendente)
    const createRes = await fetch(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        categoryId: activeCategoryId,
        year: 2026,
        month: 12,
        limitAmount: 1000,
        notes: "Mercado mensal",
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      data: { id: string; spentAmount: number; pendingAmount: number; alertStatus: string };
    };
    assert.equal(createdBody.data.spentAmount, 850);
    assert.equal(createdBody.data.pendingAmount, 120);
    assert.equal(createdBody.data.alertStatus, BudgetAlertStatus.WARNING);

    // Duplicidade -> 409
    const dupRes = await fetch(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        categoryId: activeCategoryId,
        year: 2026,
        month: 12,
        limitAmount: 1200,
      }),
    });
    assert.equal(dupRes.status, 409);

    // Listagem com meta
    const listRes = await fetch(`${baseUrl}?year=2026&month=12&alertStatus=WARNING`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: Array<{ id: string }>;
      meta: { totalLimit: number; totalSpent: number; totalPending: number; warningCount: number };
    };
    assert.equal(listBody.data.length, 1);
    assert.equal(listBody.meta.totalLimit, 1000);
    assert.equal(listBody.meta.totalSpent, 850);
    assert.equal(listBody.meta.totalPending, 120);
    assert.equal(listBody.meta.warningCount, 1);

    // Copiar para 01/2027 -> 200 (1 copiado)
    const copyRes = await fetch(`${baseUrl}/copy-previous`, {
      method: "POST",
      headers,
      body: JSON.stringify({ year: 2027, month: 1 }),
    });
    assert.equal(copyRes.status, 200);
    const copyBody = (await copyRes.json()) as { data: { copiedCount: number; skippedCount: number } };
    assert.equal(copyBody.data.copiedCount, 1);
    assert.equal(copyBody.data.skippedCount, 0);

    // PATCH rejeita categoryId (somente limitAmount e notes permitidos) -> 400
    const forbiddenPatch = await fetch(`${baseUrl}/${createdBody.data.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ limitAmount: 1200, categoryId: activeCategoryId }),
    });
    assert.equal(forbiddenPatch.status, 400);

    // PATCH válido com somente autoRenew -> 200 e não expõe campo interno autoRenewedToCompetence
    const autoRenewPatchRes = await fetch(`${baseUrl}/${createdBody.data.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ autoRenew: true }),
    });
    assert.equal(autoRenewPatchRes.status, 200);
    const autoRenewPatchBody = (await autoRenewPatchRes.json()) as {
      data: { autoRenew: boolean; autoRenewedToCompetence?: unknown };
    };
    assert.equal(autoRenewPatchBody.data.autoRenew, true);
    assert.equal("autoRenewedToCompetence" in autoRenewPatchBody.data, false);

    // PATCH válido -> 200
    const patchRes = await fetch(`${baseUrl}/${createdBody.data.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ limitAmount: 1200, notes: "Atualizado" }),
    });
    assert.equal(patchRes.status, 200);
    const patchBody = (await patchRes.json()) as {
      data: { limitAmount: number; alertStatus: string; autoRenew: boolean };
    };
    assert.equal(patchBody.data.limitAmount, 1200);
    assert.equal(patchBody.data.alertStatus, BudgetAlertStatus.ON_TRACK);
    assert.equal(patchBody.data.autoRenew, true);

    // Anti-IDOR (outro usuário recebe 404 em GET/PATCH/DELETE)
    for (const [method, body] of [
      ["GET", undefined],
      ["PATCH", { limitAmount: 500 }],
      ["DELETE", undefined],
    ] as const) {
      const res = await fetch(`${baseUrl}/${createdBody.data.id}`, {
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

    // DELETE -> 204 e GET subsequente -> 404
    const delRes = await fetch(`${baseUrl}/${createdBody.data.id}`, {
      method: "DELETE",
      headers: { Origin: origin, Cookie: ownerCookie, "x-csrf-token": csrfToken },
    });
    assert.equal(delRes.status, 204);

    const getDeletedRes = await fetch(`${baseUrl}/${createdBody.data.id}`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(getDeletedRes.status, 404);
  });
});
