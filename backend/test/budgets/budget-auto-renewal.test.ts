import assert from "node:assert/strict";
import test from "node:test";
import {
  AutoRenewBudgetsService,
  BudgetAutoRenewalScheduler,
  PrismaBudgetRepository,
  getBudgetRenewalSaoPauloClockParts,
  type IBudgetRepository,
  type PrismaBudgetClient,
} from "../../src/modules/budgets/index.js";
import { JobExecutionLock } from "../../src/shared/application/concurrency/job-execution-lock.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

interface StubBudgetRow {
  id: string;
  userId: string;
  categoryId: string;
  year: number;
  month: number;
  limitAmount: string;
  notes: string | null;
  autoRenew: boolean;
  autoRenewedToCompetence: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StubPrismaState {
  budgets: StubBudgetRow[];
  categories: Map<string, string>;
  users: Map<string, string>;
}

function matchesPriorCompetence(row: StubBudgetRow, targetYear: number, targetMonth: number): boolean {
  return row.year < targetYear || (row.year === targetYear && row.month < targetMonth);
}

function createStubPrismaClient(state: StubPrismaState): PrismaBudgetClient {
  const budgetDelegate = {
    create: async () => {
      throw new Error("não utilizado");
    },
    findFirst: async () => null,
    findUniqueOrThrow: async () => {
      throw new Error("não utilizado");
    },
    deleteMany: async () => ({ count: 0 }),
    findMany: async (args: {
      where?: Record<string, unknown>;
      distinct?: string[];
      select?: Record<string, boolean>;
      take?: number;
      orderBy?: Array<Record<string, "asc" | "desc">>;
    }) => {
      const where = args.where ?? {};
      let filtered = state.budgets.filter((row) => {
        if (typeof where.userId === "string" && row.userId !== where.userId) return false;
        if (
          where.userId &&
          typeof where.userId === "object" &&
          "gt" in where.userId &&
          typeof where.userId.gt === "string"
        ) {
          if (!(row.userId > where.userId.gt)) return false;
        }
        if (typeof where.autoRenew === "boolean" && row.autoRenew !== where.autoRenew) {
          return false;
        }
        if (where.autoRenewedToCompetence === null && row.autoRenewedToCompetence !== null) {
          return false;
        }
        if (
          where.categoryId &&
          typeof where.categoryId === "object" &&
          "in" in where.categoryId &&
          Array.isArray(where.categoryId.in)
        ) {
          if (!where.categoryId.in.includes(row.categoryId)) return false;
        }
        if (
          where.category &&
          typeof where.category === "object" &&
          "status" in where.category
        ) {
          if (state.categories.get(row.categoryId) !== where.category.status) return false;
        }
        if (where.user && typeof where.user === "object" && "status" in where.user) {
          if (state.users.get(row.userId) !== where.user.status) return false;
        }
        if (Array.isArray(where.OR)) {
          const yearLtClause = where.OR.find(
            (clause) =>
              clause &&
              typeof clause === "object" &&
              "year" in clause &&
              typeof clause.year === "object" &&
              clause.year !== null &&
              "lt" in clause.year,
          ) as { year: { lt: number } } | undefined;
          const sameYearClause = where.OR.find(
            (clause) =>
              clause &&
              typeof clause === "object" &&
              "year" in clause &&
              typeof clause.year === "number",
          ) as { year: number; month: { lt: number } } | undefined;
          if (yearLtClause && sameYearClause) {
            if (!matchesPriorCompetence(row, yearLtClause.year.lt, sameYearClause.month.lt)) {
              return false;
            }
          }
        }
        return true;
      });

      if (Array.isArray(args.orderBy)) {
        filtered = [...filtered].sort((a, b) => {
          for (const rule of args.orderBy!) {
            const [key, dir] = Object.entries(rule)[0]!;
            const sign = dir === "desc" ? -1 : 1;
            const av = a[key as keyof StubBudgetRow];
            const bv = b[key as keyof StubBudgetRow];
            if (av instanceof Date && bv instanceof Date) {
              if (av.getTime() !== bv.getTime()) return (av.getTime() - bv.getTime()) * sign;
            } else if (typeof av === "number" && typeof bv === "number") {
              if (av !== bv) return (av - bv) * sign;
            } else if (typeof av === "string" && typeof bv === "string") {
              const cmp = av.localeCompare(bv);
              if (cmp !== 0) return cmp * sign;
            }
          }
          return 0;
        });
      }

      if (args.distinct?.includes("userId")) {
        const seen = new Set<string>();
        filtered = filtered.filter((row) => {
          if (seen.has(row.userId)) return false;
          seen.add(row.userId);
          return true;
        });
      }

      if (typeof args.take === "number") {
        filtered = filtered.slice(0, args.take);
      }

      if (args.select?.userId) {
        return filtered.map((row) => ({ userId: row.userId }));
      }

      return filtered.map((row) => ({ ...row }));
    },
    updateMany: async (args: {
      where: { id?: string; userId?: string; autoRenewedToCompetence?: string | null };
      data: { autoRenewedToCompetence?: string | null; updatedAt?: Date };
    }) => {
      let count = 0;
      for (const row of state.budgets) {
        if (args.where.id && row.id !== args.where.id) continue;
        if (args.where.userId && row.userId !== args.where.userId) continue;
        if (
          args.where.autoRenewedToCompetence === null &&
          row.autoRenewedToCompetence !== null
        ) {
          continue;
        }
        if (args.data.autoRenewedToCompetence !== undefined) {
          row.autoRenewedToCompetence = args.data.autoRenewedToCompetence;
        }
        if (args.data.updatedAt) {
          row.updatedAt = args.data.updatedAt;
        }
        count += 1;
      }
      return { count };
    },
    createMany: async (args: {
      data: StubBudgetRow[];
      skipDuplicates?: boolean;
    }) => {
      let count = 0;
      for (const item of args.data) {
        const duplicate = state.budgets.some(
          (row) =>
            row.userId === item.userId &&
            row.categoryId === item.categoryId &&
            row.year === item.year &&
            row.month === item.month,
        );
        if (duplicate) {
          if (args.skipDuplicates) continue;
          throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        }
        state.budgets.push({ ...item });
        count += 1;
      }
      return { count };
    },
  };

  return {
    budget: budgetDelegate as unknown as PrismaBudgetClient["budget"],
    $transaction: (async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ budget: budgetDelegate })) as unknown as PrismaBudgetClient["$transaction"],
  };
}

test("AutoRenewBudgetsService executa apenas na competência atual de America/Sao_Paulo e isola falhas por usuário no lote", async () => {
  const calls: Array<{ userId: string; year: number; month: number }> = [];
  const fakeRepo: Pick<
    IBudgetRepository,
    "autoRenewEligibleBudgetsForUser" | "findActiveUserIdsWithPendingAutoRenewal"
  > = {
    autoRenewEligibleBudgetsForUser: async (userId, year, month) => {
      calls.push({ userId, year, month });
      if (userId === "user-fail") {
        throw new Error("Erro isolado");
      }
      return { createdCount: 1, markedSourceCount: 1 };
    },
    findActiveUserIdsWithPendingAutoRenewal: async (_year, _month, _limit, afterUserId) =>
      afterUserId ? [] : ["user-1", "user-fail", "user-2"],
  };

  const service = new AutoRenewBudgetsService(fakeRepo as IBudgetRepository, noopLogger);
  const now = new Date("2026-12-05T12:00:00.000Z");

  // Mês futuro ou passado nunca aciona o repositório.
  const futureResult = await service.renewForUserIfCurrentCompetence("user-1", 2027, 1, now);
  assert.deepEqual(futureResult, { createdCount: 0, markedSourceCount: 0 });
  const pastResult = await service.renewForUserIfCurrentCompetence("user-1", 2026, 11, now);
  assert.deepEqual(pastResult, { createdCount: 0, markedSourceCount: 0 });
  assert.equal(calls.length, 0);

  // Mês atual aciona normalmente.
  const currentResult = await service.renewForUserIfCurrentCompetence("user-1", 2026, 12, now);
  assert.deepEqual(currentResult, { createdCount: 1, markedSourceCount: 1 });
  assert.equal(calls.length, 1);

  // Batch de usuários ativos isola erro do user-fail e processa user-2.
  const batch = await service.renewAllActiveUsers(now);
  assert.deepEqual(batch, {
    targetCompetence: "2026-12",
    processedUsers: 3,
    createdCount: 2,
    markedSourceCount: 2,
    failedUsers: 1,
  });
});

test("PrismaBudgetRepository renova elegíveis, respeita exclusão manual, orçamento pré-existente, desativação, salto de mês e categoria inativa", async () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const inactiveUserId = "22222222-2222-4222-8222-222222222222";
  const catActive = "aaaa0000-0000-4000-8000-000000000001";
  const catManualTarget = "aaaa0000-0000-4000-8000-000000000002";
  const catDisabledLater = "aaaa0000-0000-4000-8000-000000000003";
  const catInactive = "aaaa0000-0000-4000-8000-000000000004";
  const catSkippedMonth = "aaaa0000-0000-4000-8000-000000000005";

  const state: StubPrismaState = {
    categories: new Map([
      [catActive, "ACTIVE"],
      [catManualTarget, "ACTIVE"],
      [catDisabledLater, "ACTIVE"],
      [catInactive, "INACTIVE"],
      [catSkippedMonth, "ACTIVE"],
    ]),
    users: new Map([
      [userId, "ACTIVE"],
      [inactiveUserId, "INACTIVE"],
    ]),
    budgets: [
      // 1. Elegível em 12/2026 -> deve gerar 01/2027 com autoRenew=true e marcar 2027-01 na origem.
      {
        id: "b1000000-0000-4000-8000-000000000001",
        userId,
        categoryId: catActive,
        year: 2026,
        month: 12,
        limitAmount: "1200.00",
        notes: "Feira",
        autoRenew: true,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      // 2. Origem com autoRenew=true, mas usuário já criou manualmente em 01/2027 -> preserva manual e marca origem.
      {
        id: "b1000000-0000-4000-8000-000000000002",
        userId,
        categoryId: catManualTarget,
        year: 2026,
        month: 12,
        limitAmount: "900.00",
        notes: null,
        autoRenew: true,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      {
        id: "b1000000-0000-4000-8000-000000000099",
        userId,
        categoryId: catManualTarget,
        year: 2027,
        month: 1,
        limitAmount: "1500.00",
        notes: "Manual no mês alvo",
        autoRenew: false,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-12-20T10:00:00.000Z"),
        updatedAt: new Date("2026-12-20T10:00:00.000Z"),
      },
      // 3. Em 11/2026 tinha autoRenew=true, porém em 12/2026 o usuário desativou (autoRenew=false) -> cadeia encerrada!
      {
        id: "b1000000-0000-4000-8000-000000000003",
        userId,
        categoryId: catDisabledLater,
        year: 2026,
        month: 11,
        limitAmount: "400.00",
        notes: null,
        autoRenew: true,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-11-01T10:00:00.000Z"),
        updatedAt: new Date("2026-11-01T10:00:00.000Z"),
      },
      {
        id: "b1000000-0000-4000-8000-000000000004",
        userId,
        categoryId: catDisabledLater,
        year: 2026,
        month: 12,
        limitAmount: "450.00",
        notes: null,
        autoRenew: false,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      // 4. Categoria inativa -> ignorada.
      {
        id: "b1000000-0000-4000-8000-000000000005",
        userId,
        categoryId: catInactive,
        year: 2026,
        month: 12,
        limitAmount: "300.00",
        notes: null,
        autoRenew: true,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      // 5. Salto de mês: orçamento de 11/2026 não renovado em 12/2026 deve ser capturado ao entrar em 01/2027.
      {
        id: "b1000000-0000-4000-8000-000000000006",
        userId,
        categoryId: catSkippedMonth,
        year: 2026,
        month: 11,
        limitAmount: "700.00",
        notes: "Salto",
        autoRenew: true,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-11-01T10:00:00.000Z"),
        updatedAt: new Date("2026-11-01T10:00:00.000Z"),
      },
      // 6. Usuário INACTIVE não deve aparecer em findActiveUserIdsWithPendingAutoRenewal.
      {
        id: "b1000000-0000-4000-8000-000000000007",
        userId: inactiveUserId,
        categoryId: catActive,
        year: 2026,
        month: 12,
        limitAmount: "500.00",
        notes: null,
        autoRenew: true,
        autoRenewedToCompetence: null,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    ],
  };

  const repo = new PrismaBudgetRepository(createStubPrismaClient(state));

  // Apenas usuários ACTIVE são retornados na varredura do cron.
  const activeUsers = await repo.findActiveUserIdsWithPendingAutoRenewal(2027, 1, 100);
  assert.deepEqual(activeUsers, [userId]);

  // Execuções concorrentes reivindicam a origem atomicamente sem erro nem duplicidade.
  const [firstRun, secondRun] = await Promise.all([
    repo.autoRenewEligibleBudgetsForUser(userId, 2027, 1, new Date("2027-01-01T03:00:00.000Z")),
    repo.autoRenewEligibleBudgetsForUser(userId, 2027, 1, new Date("2027-01-01T03:00:01.000Z")),
  ]);

  assert.equal(firstRun.createdCount + secondRun.createdCount, 2); // catActive + catSkippedMonth
  assert.equal(firstRun.markedSourceCount + secondRun.markedSourceCount, 3); // + catManualTarget

  const janCatActive = state.budgets.find(
    (row) => row.userId === userId && row.categoryId === catActive && row.year === 2027 && row.month === 1,
  );
  assert.ok(janCatActive);
  assert.equal(janCatActive.limitAmount, "1200.00");
  assert.equal(janCatActive.notes, "Feira");
  assert.equal(janCatActive.autoRenew, true);
  assert.equal(janCatActive.autoRenewedToCompetence, null);

  // Orçamento manual pré-existente permanece intacto.
  const janManual = state.budgets.find((row) => row.id === "b1000000-0000-4000-8000-000000000099");
  assert.equal(janManual?.limitAmount, "1500.00");
  assert.equal(janManual?.autoRenew, false);

  // Categoria desativada em 12/2026 e categoria inativa não foram renovadas.
  assert.equal(
    state.budgets.some((row) => row.categoryId === catDisabledLater && row.year === 2027),
    false,
  );
  assert.equal(
    state.budgets.some((row) => row.categoryId === catInactive && row.year === 2027),
    false,
  );

  // Se usuário excluir manualmente o orçamento recém-criado em 01/2027, não será recriado no mesmo mês.
  state.budgets = state.budgets.filter((row) => row.id !== janCatActive.id);
  const afterDelete = await repo.autoRenewEligibleBudgetsForUser(
    userId,
    2027,
    1,
    new Date("2027-01-02T12:00:00.000Z"),
  );
  assert.deepEqual(afterDelete, { createdCount: 0, markedSourceCount: 0 });
  assert.equal(
    state.budgets.some((row) => row.categoryId === catActive && row.year === 2027 && row.month === 1),
    false,
  );
});

test("BudgetAutoRenewalScheduler executa apenas uma vez por dia às 00h America/Sao_Paulo e respeita lock concorrente", async () => {
  let runs = 0;
  const lock = new JobExecutionLock();
  const scheduler = new BudgetAutoRenewalScheduler(
    {
      renewAllActiveUsers: async () => {
        runs += 1;
        return {
          targetCompetence: "2027-01",
          processedUsers: 1,
          createdCount: 1,
          markedSourceCount: 1,
          failedUsers: 0,
        };
      },
    },
    noopLogger,
    lock,
  );

  assert.deepEqual(
    getBudgetRenewalSaoPauloClockParts(new Date("2027-01-01T03:00:00.000Z")),
    { dateKey: "2027-01-01", hour: 0 },
  );

  // 23h em SP (02:00Z) ainda não é hora 0.
  assert.equal(await scheduler.runIfDue(new Date("2027-01-01T02:30:00.000Z")), false);

  // Se lock já estiver ocupado, não executa.
  assert.equal(lock.tryAcquire(), true);
  assert.equal(await scheduler.runIfDue(new Date("2027-01-01T03:05:00.000Z")), false);
  lock.release();

  // Às 00h em SP (03:00Z) executa 1 vez e ignora segunda chamada no mesmo dia civil.
  assert.equal(await scheduler.runIfDue(new Date("2027-01-01T03:10:00.000Z")), true);
  assert.equal(await scheduler.runIfDue(new Date("2027-01-01T03:25:00.000Z")), false);
  assert.equal(runs, 1);

  // No dia seguinte às 00h em SP volta a executar.
  assert.equal(await scheduler.runIfDue(new Date("2027-01-02T03:05:00.000Z")), true);
  assert.equal(runs, 2);

  scheduler.start();
  scheduler.start();
  scheduler.stop();
  scheduler.stop();
});
