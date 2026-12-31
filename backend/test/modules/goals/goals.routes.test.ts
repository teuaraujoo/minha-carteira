import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router } from "express";
import { createApp } from "../../../src/app/app.js";
import type { IRefreshTokenRepository } from "../../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { createCsrfToken } from "../../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../src/modules/auth/presentation/security/auth-cookies.js";
import {
  ContributionKind,
  Goal,
  GoalContribution,
  GoalContributionMode,
  GoalStatus,
  GoalsService,
  createGoalsRouter,
  type IGoalContributionRepository,
  type IGoalRepository,
} from "../../../src/modules/goals/index.js";
import type {
  GoalContributionSeriesItem,
  GoalContributionWithAccount,
  RecordGoalContributionInput,
  RecordGoalContributionResult,
  ReverseGoalContributionInput,
  ReverseGoalContributionResult,
} from "../../../src/modules/goals/domain/interfaces/goal-contribution-repository.interface.js";
import { AppError } from "../../../src/shared/presentation/http/app-error.js";
import type {
  CreateGoalInput,
  UpdateGoalInput,
} from "../../../src/modules/goals/domain/interfaces/goal-repository.interface.js";
import type { UserService } from "../../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../../src/shared/application/logging/app-logger.js";

const origin = "https://carteira.example";
const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const ownerSessionId = "33333333-3333-4333-8333-333333333333";
const otherSessionId = "44444444-4444-4444-8444-444444444444";
const accountId = "55555555-5555-4555-8555-555555555555";

class HttpMemoryGoalRepository implements IGoalRepository {
  readonly items = new Map<string, Goal>();

  async create(input: CreateGoalInput): Promise<Goal> {
    const now = new Date();
    const goal = new Goal({
      id: input.id,
      userId: input.userId,
      name: input.name,
      description: input.description,
      color: input.color,
      icon: input.icon,
      targetAmount: input.targetAmount,
      currentAmount: 0,
      targetDate: input.targetDate,
      status: GoalStatus.ACTIVE,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.items.set(goal.id, goal);
    return goal;
  }

  async findByIdAndUser(id: string, userId: string): Promise<Goal | null> {
    const goal = this.items.get(id);
    if (!goal || goal.userId !== userId) return null;
    return goal;
  }

  async listByUser(params: {
    userId: string;
    status?: GoalStatus;
    offset: number;
    limit: number;
  }): Promise<{ items: Goal[]; total: number }> {
    const filtered = Array.from(this.items.values()).filter(
      (goal) =>
        goal.userId === params.userId &&
        (params.status === undefined || goal.status === params.status),
    );
    return {
      items: filtered.slice(params.offset, params.offset + params.limit),
      total: filtered.length,
    };
  }

  async update(input: UpdateGoalInput): Promise<Goal> {
    const existing = this.items.get(input.id);
    if (!existing || existing.userId !== input.userId) {
      throw new Error("Meta não encontrada.");
    }
    const updated = new Goal({
      id: existing.id,
      userId: existing.userId,
      name: input.name ?? existing.name,
      description: input.description !== undefined ? input.description : existing.description,
      color: input.color !== undefined ? input.color : existing.color,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      targetAmount: input.targetAmount !== undefined ? input.targetAmount : existing.targetAmount,
      currentAmount: existing.currentAmount,
      targetDate: input.targetDate !== undefined ? input.targetDate : existing.targetDate,
      status: input.status ?? existing.status,
      completedAt: input.completedAt !== undefined ? input.completedAt : existing.completedAt,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
    });
    this.items.set(updated.id, updated);
    return updated;
  }

  async deleteByIdAndUser(id: string, userId: string): Promise<boolean> {
    const existing = this.items.get(id);
    if (!existing || existing.userId !== userId) return false;
    this.items.delete(id);
    return true;
  }
}

class HttpMemoryGoalContributionRepository implements IGoalContributionRepository {
  readonly contributions: GoalContributionWithAccount[] = [];

  constructor(private readonly goalRepo: HttpMemoryGoalRepository) {}

  async recordContributionWithTransaction(
    input: RecordGoalContributionInput,
  ): Promise<RecordGoalContributionResult> {
    const goal = this.goalRepo.items.get(input.goalId);
    if (!goal || goal.userId !== input.userId || goal.status !== GoalStatus.ACTIVE) {
      throw new Error("Meta inválida.");
    }

    const newAmount = Math.round((goal.currentAmount + input.amount) * 100) / 100;
    const reached = goal.targetAmount !== null && newAmount >= goal.targetAmount;

    const updatedGoal = new Goal({
      ...goal,
      currentAmount: newAmount,
      status: reached ? GoalStatus.COMPLETED : goal.status,
      completedAt: reached ? new Date() : goal.completedAt,
      updatedAt: new Date(),
    });
    this.goalRepo.items.set(updatedGoal.id, updatedGoal);

    const record: GoalContributionWithAccount = {
      contribution: new GoalContribution({
        id: input.contributionId,
        goalId: input.goalId,
        userId: input.userId,
        mode: input.mode ?? GoalContributionMode.EXPENSE,
        accountId: input.accountId,
        destinationAccountId: input.destinationAccountId ?? null,
        transactionId: input.transactionId,
        amount: input.amount,
        description: input.description,
        contributedAt: input.contributedAt,
        createdAt: new Date(),
      }),
      account: input.accountId ? { id: input.accountId, name: "Conta Principal" } : null,
      destinationAccount: input.destinationAccountId
        ? { id: input.destinationAccountId, name: "Corretora" }
        : null,
      isReversed: false,
    };
    this.contributions.push(record);
    return { contribution: record, updatedGoal };
  }

  async reverseContribution(
    input: ReverseGoalContributionInput,
  ): Promise<ReverseGoalContributionResult> {
    const target = this.contributions.find(
      (item) =>
        item.contribution.id === input.contributionId &&
        item.contribution.goalId === input.goalId &&
        item.contribution.userId === input.userId,
    );
    if (!target) {
      throw new AppError({ status: 404, code: "NOT_FOUND" as never, message: "Contribuição não encontrada." });
    }
    if (target.contribution.transactionId !== null || target.isReversed) {
      throw new AppError({
        status: 409,
        code: "CONFLICT" as never,
        message: "Não é possível estornar esta contribuição diretamente.",
      });
    }
    target.isReversed = true;
    const goal = this.goalRepo.items.get(input.goalId)!;
    const updatedGoal = new Goal({
      ...goal,
      currentAmount: Math.max(0, Math.round((goal.currentAmount - target.contribution.amount) * 100) / 100),
      updatedAt: input.reversedAt,
    });
    this.goalRepo.items.set(updatedGoal.id, updatedGoal);

    const reversal: GoalContributionWithAccount = {
      contribution: new GoalContribution({
        id: input.reversalId,
        goalId: input.goalId,
        userId: input.userId,
        mode: GoalContributionMode.RECORD_ONLY,
        accountId: target.contribution.accountId,
        destinationAccountId: null,
        kind: ContributionKind.REVERSAL,
        transactionId: null,
        reversedContributionId: target.contribution.id,
        amount: target.contribution.amount,
        description: "Estorno direto",
        contributedAt: input.reversedAt,
        createdAt: input.reversedAt,
      }),
      account: target.account,
      destinationAccount: null,
      isReversed: false,
    };
    this.contributions.push(reversal);
    return { reversal, updatedGoal };
  }

  async listByGoal(params: {
    goalId: string;
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GoalContributionWithAccount[]; total: number }> {
    const filtered = this.contributions.filter(
      (item) =>
        item.contribution.goalId === params.goalId && item.contribution.userId === params.userId,
    );
    return {
      items: filtered.slice(params.offset, params.offset + params.limit),
      total: filtered.length,
    };
  }

  async getSeriesByGoal(goalId: string, userId: string): Promise<GoalContributionSeriesItem[]> {
    const filtered = this.contributions.filter(
      (item) => item.contribution.goalId === goalId && item.contribution.userId === userId,
    );
    let cumulative = 0;
    return filtered.map((item) => {
      cumulative += item.contribution.amount;
      return {
        date: item.contribution.contributedAt.toISOString().slice(0, 10),
        totalAmount: item.contribution.amount,
        cumulativeAmount: cumulative,
      };
    });
  }
}

async function withGoalsServer(
  run: (ctx: {
    baseUrl: string;
    ownerCookie: string;
    otherCookie: string;
    csrfToken: string;
  }) => Promise<void>,
): Promise<void> {
  const goalRepo = new HttpMemoryGoalRepository();
  const contribRepo = new HttpMemoryGoalContributionRepository(goalRepo);
  const goalsService = new GoalsService(goalRepo, contribRepo);
  const jwtProvider = new JsonWebTokenProvider("segredo-goals-http-teste", "minha-carteira-api");

  const ownerToken = await jwtProvider.signAccessToken({
    userId: ownerId,
    sessionId: ownerSessionId,
  });
  const otherToken = await jwtProvider.signAccessToken({
    userId: otherUserId,
    sessionId: otherSessionId,
  });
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

  const goalsRouter = createGoalsRouter(
    goalsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    [origin],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    goalsRouter,
    allowedOrigins: [origin],
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;

  try {
    await run({
      baseUrl: `http://127.0.0.1:${address.port}`,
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

test("rotas /api/v1/goals exigem autenticação, CSRF, validam entrada e isolam por usuário", async () => {
  await withGoalsServer(async ({ baseUrl, ownerCookie, otherCookie, csrfToken }) => {
    const unauth = await fetch(`${baseUrl}/api/v1/goals`);
    assert.equal(unauth.status, 401);

    const missingCsrf = await fetch(`${baseUrl}/api/v1/goals`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        origin,
      },
      body: JSON.stringify({ name: "Sem CSRF" }),
    });
    assert.equal(missingCsrf.status, 403);

    const createdRes = await fetch(`${baseUrl}/api/v1/goals`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
      body: JSON.stringify({
        name: "Reserva",
        targetAmount: 500,
        color: "#00C7C4",
        icon: "piggy-bank",
      }),
    });
    assert.equal(createdRes.status, 201);
    const createdBody = (await createdRes.json()) as { data: { id: string; status: string } };
    const goalId = createdBody.data.id;

    const idorRes = await fetch(`${baseUrl}/api/v1/goals/${goalId}`, {
      headers: { cookie: otherCookie },
    });
    assert.equal(idorRes.status, 404);

    const emptyPatch = await fetch(`${baseUrl}/api/v1/goals/${goalId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);

    const contribRes = await fetch(`${baseUrl}/api/v1/goals/${goalId}/contributions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
      body: JSON.stringify({ accountId, amount: 500, description: "Aporte único" }),
    });
    assert.equal(contribRes.status, 201);
    const contribBody = (await contribRes.json()) as {
      data: { goal: { status: string; progressPercentage: number } };
    };
    assert.equal(contribBody.data.goal.status, "COMPLETED");
    assert.equal(contribBody.data.goal.progressPercentage, 100);

    const listContribs = await fetch(`${baseUrl}/api/v1/goals/${goalId}/contributions`, {
      headers: { cookie: ownerCookie },
    });
    assert.equal(listContribs.status, 200);

    const deleteRes = await fetch(`${baseUrl}/api/v1/goals/${goalId}`, {
      method: "DELETE",
      headers: {
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
    });
    assert.equal(deleteRes.status, 204);
  });
});

test("rotas HTTP de metas híbridas: RECORD_ONLY, TRANSFER e POST /contributions/:id/reverse", async () => {
  await withGoalsServer(async ({ baseUrl, ownerCookie, csrfToken }) => {
    const destAccountId = "66666666-6666-4666-8666-666666666666";
    const createRes = await fetch(`${baseUrl}/api/v1/goals`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
      body: JSON.stringify({ name: "Meta Híbrida HTTP", targetAmount: 1000 }),
    });
    assert.equal(createRes.status, 201);
    const { data: createdGoal } = (await createRes.json()) as { data: { id: string } };

    // RECORD_ONLY sem conta (201)
    const recordOnlyRes = await fetch(`${baseUrl}/api/v1/goals/${createdGoal.id}/contributions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
      body: JSON.stringify({
        mode: GoalContributionMode.RECORD_ONLY,
        amount: 250,
        description: "Registro manual",
      }),
    });
    assert.equal(recordOnlyRes.status, 201);
    const recordOnlyBody = (await recordOnlyRes.json()) as {
      data: {
        contribution: { id: string; mode: string; accountId: string | null; transactionId: string | null };
        goal: { currentAmount: number };
      };
    };
    assert.equal(recordOnlyBody.data.contribution.mode, GoalContributionMode.RECORD_ONLY);
    assert.equal(recordOnlyBody.data.contribution.accountId, null);
    assert.equal(recordOnlyBody.data.contribution.transactionId, null);
    assert.equal(recordOnlyBody.data.goal.currentAmount, 250);

    // TRANSFER (201)
    const transferRes = await fetch(`${baseUrl}/api/v1/goals/${createdGoal.id}/contributions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": csrfToken,
        origin,
      },
      body: JSON.stringify({
        mode: GoalContributionMode.TRANSFER,
        accountId,
        destinationAccountId: destAccountId,
        amount: 300,
      }),
    });
    assert.equal(transferRes.status, 201);
    const transferBody = (await transferRes.json()) as {
      data: {
        contribution: { id: string; mode: string; destinationAccountId: string | null; transactionId: string | null };
        goal: { currentAmount: number };
      };
    };
    assert.equal(transferBody.data.contribution.mode, GoalContributionMode.TRANSFER);
    assert.equal(transferBody.data.contribution.destinationAccountId, destAccountId);
    assert.ok(transferBody.data.contribution.transactionId);
    assert.equal(transferBody.data.goal.currentAmount, 550);

    // Estorno direto em TRANSFER vinculada a transação -> 409
    const invalidReverse = await fetch(
      `${baseUrl}/api/v1/goals/${createdGoal.id}/contributions/${transferBody.data.contribution.id}/reverse`,
      {
        method: "POST",
        headers: { cookie: ownerCookie, "x-csrf-token": csrfToken, origin },
      },
    );
    assert.equal(invalidReverse.status, 409);

    // Estorno direto em RECORD_ONLY -> 200 e reduz currentAmount de 550 para 300
    const reverseRes = await fetch(
      `${baseUrl}/api/v1/goals/${createdGoal.id}/contributions/${recordOnlyBody.data.contribution.id}/reverse`,
      {
        method: "POST",
        headers: { cookie: ownerCookie, "x-csrf-token": csrfToken, origin },
      },
    );
    assert.equal(reverseRes.status, 200);
    const reverseBody = (await reverseRes.json()) as {
      data: { reversal: { kind: string }; goal: { currentAmount: number } };
    };
    assert.equal(reverseBody.data.reversal.kind, "REVERSAL");
    assert.equal(reverseBody.data.goal.currentAmount, 300);

    // Reestorno duplicado -> 409
    const duplicateReverse = await fetch(
      `${baseUrl}/api/v1/goals/${createdGoal.id}/contributions/${recordOnlyBody.data.contribution.id}/reverse`,
      {
        method: "POST",
        headers: { cookie: ownerCookie, "x-csrf-token": csrfToken, origin },
      },
    );
    assert.equal(duplicateReverse.status, 409);
  });
});
