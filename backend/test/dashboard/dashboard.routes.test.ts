import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { Router } from "express";
import { createApp } from "../../src/app/app.js";
import { AccountType } from "../../src/modules/accounts/domain/enums/account.enums.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import {
  BudgetsService,
  type IBudgetRepository,
} from "../../src/modules/budgets/index.js";
import type { CategoriesService } from "../../src/modules/categories/index.js";
import {
  DashboardService,
  createDashboardRouter,
  type IDashboardRepository,
} from "../../src/modules/dashboard/index.js";
import {
  TransactionStatus,
  TransactionType,
} from "../../src/modules/transactions/domain/enums/transaction.enums.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

const origin = "https://carteira.example";
const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const ownerSessionId = "33333333-3333-4333-8333-333333333333";
const otherSessionId = "44444444-4444-4444-8444-444444444444";

async function withDashboardServer(
  run: (ctx: {
    baseUrl: string;
    ownerCookie: string;
    otherCookie: string;
  }) => Promise<void>,
): Promise<void> {
  const dashboardRepository: IDashboardRepository = {
    findActiveAccounts: async (userId) =>
      userId === ownerId
        ? [
            {
              id: "acc-owner",
              name: "Conta Owner",
              type: AccountType.CHECKING,
              institution: "Itaú",
              color: "#012048",
              currentBalance: 2500,
            },
            {
              id: "acc-owner-inv",
              name: "Corretora Owner",
              type: AccountType.INVESTMENT,
              institution: "BTG Pactual",
              color: "#015363",
              currentBalance: 8300,
            },
          ]
        : [],
    aggregateConfirmedMonthlyTotals: async (userId) =>
      userId === ownerId
        ? [
            { year: 2026, month: 10, type: TransactionType.INCOME, total: 4000 },
            { year: 2026, month: 11, type: TransactionType.INCOME, total: 5000 },
            { year: 2026, month: 11, type: TransactionType.EXPENSE, total: 2000 },
          ]
        : [],
    getPendingSummaryAndItems: async (userId) =>
      userId === ownerId
        ? {
            totalCount: 1,
            overdueCount: 0,
            totalPendingIncome: 0,
            totalPendingExpense: 300,
            items: [
              {
                id: "tx-pending",
                description: "Energia",
                amount: 300,
                type: TransactionType.EXPENSE,
                status: TransactionStatus.PENDING,
                transactionDate: "2026-12-10",
                accountId: "acc-owner",
                accountName: "Conta Owner",
                categoryId: null,
                categoryName: null,
                categoryColor: null,
                recurringTransactionId: null,
                recurrenceOccurrenceDate: null,
              },
            ],
          }
        : {
            totalCount: 0,
            overdueCount: 0,
            totalPendingIncome: 0,
            totalPendingExpense: 0,
            items: [],
          },
    findRecentTransactions: async (userId) =>
      userId === ownerId
        ? [
            {
              id: "tx-recent",
              description: "Salário",
              amount: 5000,
              type: TransactionType.INCOME,
              status: TransactionStatus.CONFIRMED,
              transactionDate: "2026-11-05",
              accountId: "acc-owner",
              accountName: "Conta Owner",
              categoryId: null,
              categoryName: null,
              categoryColor: null,
              recurringTransactionId: null,
              recurrenceOccurrenceDate: null,
            },
          ]
        : [],
  };

  const budgetRepository: IBudgetRepository = {
    create: async () => {
      throw new Error("não utilizado");
    },
    createMany: async () => [],
    findByIdAndUserId: async () => null,
    findByUserCategoryAndCompetence: async () => null,
    findAllByUserAndCompetence: async () => [],
    findManyByUserId: async (query) => ({
      items: [],
      total: 0,
      summary: {
        year: query.year,
        month: query.month,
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
    update: async () => {
      throw new Error("não utilizado");
    },
    deleteByIdAndUserId: async () => false,
    autoRenewEligibleBudgetsForUser: async () => ({ createdCount: 0, markedSourceCount: 0 }),
    findActiveUserIdsWithPendingAutoRenewal: async () => [],
  };

  const budgetsService = new BudgetsService(
    budgetRepository,
    {} as CategoriesService,
    noopLogger,
  );
  const dashboardService = new DashboardService(
    dashboardRepository,
    budgetsService,
    noopLogger,
    () => new Date("2026-12-06T12:00:00.000Z"),
  );

  const jwtProvider = new JsonWebTokenProvider("segredo-dashboard-http-teste", "minha-carteira-api");
  const ownerToken = await jwtProvider.signAccessToken({ userId: ownerId, sessionId: ownerSessionId });
  const otherToken = await jwtProvider.signAccessToken({ userId: otherUserId, sessionId: otherSessionId });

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

  const dashboardRouter = createDashboardRouter(
    dashboardService,
    jwtProvider,
    refreshTokenRepository,
    userService,
  );

  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    dashboardRouter,
    allowedOrigins: [origin],
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;

  try {
    await run({
      baseUrl: `http://127.0.0.1:${address.port}/api/v1/dashboard`,
      ownerCookie: `${AUTH_COOKIE_NAMES.access}=${ownerToken}`,
      otherCookie: `${AUTH_COOKIE_NAMES.access}=${otherToken}`,
    });
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("GET /api/v1/dashboard exige autenticação (401)", async () => {
  await withDashboardServer(async ({ baseUrl }) => {
    const response = await fetch(baseUrl);
    assert.equal(response.status, 401);
  });
});

test("GET /api/v1/dashboard valida query params com .strict() e retorna 400", async () => {
  await withDashboardServer(async ({ baseUrl, ownerCookie }) => {
    const invalidUrls = [
      `${baseUrl}?competence=2026-13`,
      `${baseUrl}?competence=abc`,
      `${baseUrl}?competence=1999-12`,
      `${baseUrl}?months=2`,
      `${baseUrl}?months=13`,
      `${baseUrl}?months=abc`,
      `${baseUrl}?accountId=11111111-1111-4111-8111-111111111111`,
    ];

    for (const url of invalidUrls) {
      const response = await fetch(url, {
        headers: { Cookie: ownerCookie },
      });
      assert.equal(response.status, 400, `Esperava 400 para ${url}`);
    }
  });
});

test("GET /api/v1/dashboard retorna envelope { data } com defaults e parâmetros explícitos isolados por usuário", async () => {
  await withDashboardServer(async ({ baseUrl, ownerCookie, otherCookie }) => {
    const defaultRes = await fetch(baseUrl, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(defaultRes.status, 200);
    const defaultBody = (await defaultRes.json()) as {
      data: {
        competence: string;
        monthsWindow: number;
        summary: {
          consolidatedBalance: number;
          consolidatedAccountsCount: number;
          investmentsBalance: number;
          investmentAccountsCount: number;
          activeAccountsCount: number;
        };
        monthlyFlow: Array<{ competence: string }>;
        accounts: Array<{ id: string }>;
        pendingTransactions: { totalCount: number };
        recentTransactions: Array<{ id: string }>;
      };
    };
    assert.equal(defaultBody.data.competence, "2026-12");
    assert.equal(defaultBody.data.monthsWindow, 6);
    assert.equal(defaultBody.data.summary.consolidatedBalance, 2500);
    assert.equal(defaultBody.data.summary.consolidatedAccountsCount, 1);
    assert.equal(defaultBody.data.summary.investmentsBalance, 8300);
    assert.equal(defaultBody.data.summary.investmentAccountsCount, 1);
    assert.equal(defaultBody.data.summary.activeAccountsCount, 2);
    assert.equal(defaultBody.data.monthlyFlow.length, 6);
    assert.equal(defaultBody.data.accounts.length, 2);
    assert.equal(defaultBody.data.pendingTransactions.totalCount, 1);
    assert.equal(defaultBody.data.recentTransactions.length, 1);

    const explicitRes = await fetch(`${baseUrl}?competence=2026-11&months=6`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(explicitRes.status, 200);
    const explicitBody = (await explicitRes.json()) as {
      data: {
        competence: string;
        previousCompetence: string;
        summary: {
          monthlyIncome: number;
          previousMonthlyIncome: number;
          incomeChangePercentage: number | null;
          monthlyExpense: number;
          monthlyResult: number;
        };
      };
    };
    assert.equal(explicitBody.data.competence, "2026-11");
    assert.equal(explicitBody.data.previousCompetence, "2026-10");
    assert.equal(explicitBody.data.summary.monthlyIncome, 5000);
    assert.equal(explicitBody.data.summary.previousMonthlyIncome, 4000);
    assert.equal(explicitBody.data.summary.incomeChangePercentage, 25);
    assert.equal(explicitBody.data.summary.monthlyExpense, 2000);
    assert.equal(explicitBody.data.summary.monthlyResult, 3000);

    // Outro usuário não enxerga dados do owner
    const otherRes = await fetch(`${baseUrl}?competence=2026-11&months=6`, {
      headers: { Cookie: otherCookie },
    });
    assert.equal(otherRes.status, 200);
    const otherBody = (await otherRes.json()) as {
      data: {
        summary: {
          consolidatedBalance: number;
          consolidatedAccountsCount: number;
          investmentsBalance: number;
          investmentAccountsCount: number;
        };
        accounts: unknown[];
      };
    };
    assert.equal(otherBody.data.summary.consolidatedBalance, 0);
    assert.equal(otherBody.data.summary.consolidatedAccountsCount, 0);
    assert.equal(otherBody.data.summary.investmentsBalance, 0);
    assert.equal(otherBody.data.summary.investmentAccountsCount, 0);
    assert.equal(otherBody.data.accounts.length, 0);
  });
});
