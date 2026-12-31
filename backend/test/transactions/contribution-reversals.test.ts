import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { createApp } from "../../src/app/app.js";
import type { AccountsService } from "../../src/modules/accounts/application/services/accounts.service.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import type { CategoriesService } from "../../src/modules/categories/application/services/categories.service.js";
import {
  ContributionKind as GoalContributionKind,
  PrismaGoalContributionRepository,
} from "../../src/modules/goals/index.js";
import {
  ContributionKind as GroupContributionKind,
  PrismaGroupContributionRepository,
} from "../../src/modules/groups/index.js";
import {
  PrismaTransactionRepository,
  TransactionMapper,
  TransactionStatus,
  TransactionType,
  TransactionsService,
  createTransactionsRouter,
  type PrismaTransactionClient,
  type PrismaTransactionScope,
} from "../../src/modules/transactions/index.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError } from "../../src/shared/presentation/http/app-error.js";

const origin = "https://carteira.example";
const ownerId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const ownerSessionId = "33333333-3333-4333-8333-333333333333";
const accountId = "55555555-5555-4555-8555-555555555555";

interface StoredTxRow {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amount: number;
  type: string;
  status: string;
  transactionDate: Date;
  notes: string | null;
  confirmedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface StoredGoalRow {
  id: string;
  name: string;
  status: string;
  currentAmount: number;
  completedAt: Date | null;
}

interface StoredGoalContribRow {
  id: string;
  goalId: string;
  userId: string;
  accountId: string;
  kind: string;
  transactionId: string | null;
  reversedContributionId: string | null;
  amount: number;
  description: string | null;
  contributedAt: Date;
}

interface StoredGroupRow {
  id: string;
  name: string;
  status: string;
  amount: number;
}

interface StoredGroupContribRow {
  id: string;
  groupId: string;
  userId: string;
  accountId: string;
  kind: string;
  transactionId: string | null;
  reversedContributionId: string | null;
  amount: number;
  description: string | null;
  contributedAt: Date;
}

function createTransactionalPrismaMock() {
  const state = {
    accounts: new Map<string, { id: string; userId: string; currentBalance: number }>([
      [accountId, { id: accountId, userId: ownerId, currentBalance: 1000 }],
    ]),
    transactions: new Map<string, StoredTxRow>(),
    goals: new Map<string, StoredGoalRow>(),
    goalContributions: [] as StoredGoalContribRow[],
    groups: new Map<string, StoredGroupRow>(),
    groupContributions: [] as StoredGroupContribRow[],
  };

  const buildScope = (snapshot: typeof state): PrismaTransactionScope => ({
    transaction: {
      create: (async () => {
        throw new Error("não utilizado");
      }) as unknown as PrismaTransactionScope["transaction"]["create"],
      findFirst: (async ({ where }: { where: { id: string; userId: string; deletedAt: null } }) => {
        const row = snapshot.transactions.get(where.id);
        if (!row || row.userId !== where.userId || row.deletedAt !== null) return null;
        return row;
      }) as unknown as PrismaTransactionScope["transaction"]["findFirst"],
      updateMany: (async ({
        where,
        data,
      }: {
        where: { id: string; userId: string; deletedAt: null; status: string };
        data: { deletedAt: Date; updatedAt: Date };
      }) => {
        const row = snapshot.transactions.get(where.id);
        if (
          !row ||
          row.userId !== where.userId ||
          row.deletedAt !== null ||
          row.status !== where.status
        ) {
          return { count: 0 };
        }
        snapshot.transactions.set(where.id, {
          ...row,
          deletedAt: data.deletedAt,
          updatedAt: data.updatedAt,
        });
        return { count: 1 };
      }) as unknown as PrismaTransactionScope["transaction"]["updateMany"],
      findUniqueOrThrow: (async () => {
        throw new Error("não utilizado");
      }) as unknown as PrismaTransactionScope["transaction"]["findUniqueOrThrow"],
    },
    account: {
      update: (async ({
        where,
        data,
      }: {
        where: { id: string; userId: string };
        data: { currentBalance: { increment?: number; decrement?: number } };
      }) => {
        const acc = snapshot.accounts.get(where.id)!;
        const delta =
          (data.currentBalance.increment ?? 0) - (data.currentBalance.decrement ?? 0);
        acc.currentBalance = Number((acc.currentBalance + delta).toFixed(2));
        return acc;
      }) as unknown as PrismaTransactionScope["account"]["update"],
    },
    goalContribution: {
      findFirst: (async ({
        where,
      }: {
        where: { transactionId?: string; kind?: string };
      }) => {
        const found = snapshot.goalContributions.find(
          (item) =>
            item.transactionId === where.transactionId &&
            (where.kind === undefined || item.kind === where.kind),
        );
        if (!found) return null;
        const goal = snapshot.goals.get(found.goalId)!;
        const reversal = snapshot.goalContributions.find(
          (item) => item.reversedContributionId === found.id,
        );
        return {
          ...found,
          goal,
          reversal: reversal ? { id: reversal.id } : null,
        };
      }) as unknown as NonNullable<PrismaTransactionScope["goalContribution"]>["findFirst"],
      create: (async ({ data }: { data: StoredGoalContribRow }) => {
        snapshot.goalContributions.push({
          ...data,
          amount: Number(data.amount),
        });
        return data;
      }) as unknown as NonNullable<PrismaTransactionScope["goalContribution"]>["create"],
    },
    goal: {
      findUnique: (async ({ where }: { where: { id: string } }) => {
        return snapshot.goals.get(where.id) ?? null;
      }) as unknown as NonNullable<PrismaTransactionScope["goal"]>["findUnique"],
      update: (async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { currentAmount: string };
      }) => {
        const goal = snapshot.goals.get(where.id)!;
        goal.currentAmount = Number(data.currentAmount);
        return goal;
      }) as unknown as NonNullable<PrismaTransactionScope["goal"]>["update"],
    },
    groupContribution: {
      findFirst: (async ({
        where,
      }: {
        where: { transactionId?: string; kind?: string };
      }) => {
        const found = snapshot.groupContributions.find(
          (item) =>
            item.transactionId === where.transactionId &&
            (where.kind === undefined || item.kind === where.kind),
        );
        if (!found) return null;
        const group = snapshot.groups.get(found.groupId)!;
        const reversal = snapshot.groupContributions.find(
          (item) => item.reversedContributionId === found.id,
        );
        return {
          ...found,
          group,
          reversal: reversal ? { id: reversal.id } : null,
        };
      }) as unknown as NonNullable<PrismaTransactionScope["groupContribution"]>["findFirst"],
      create: (async ({ data }: { data: StoredGroupContribRow }) => {
        snapshot.groupContributions.push({
          ...data,
          amount: Number(data.amount),
        });
        return data;
      }) as unknown as NonNullable<PrismaTransactionScope["groupContribution"]>["create"],
    },
    group: {
      findUnique: (async ({ where }: { where: { id: string } }) => {
        return snapshot.groups.get(where.id) ?? null;
      }) as unknown as NonNullable<PrismaTransactionScope["group"]>["findUnique"],
      update: (async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { amount: string };
      }) => {
        const group = snapshot.groups.get(where.id)!;
        group.amount = Number(data.amount);
        return group;
      }) as unknown as NonNullable<PrismaTransactionScope["group"]>["update"],
    },
  });

  const baseScope = buildScope(state);

  const client: PrismaTransactionClient = {
    transaction: {
      ...baseScope.transaction,
      findMany: (async () => []) as unknown as PrismaTransactionClient["transaction"]["findMany"],
      count: (async () => 0) as unknown as PrismaTransactionClient["transaction"]["count"],
      aggregate: (async () => ({
        _sum: { amount: 0 },
        _count: { _all: 0 },
      })) as unknown as PrismaTransactionClient["transaction"]["aggregate"],
    },
    account: baseScope.account,
    goalContribution: baseScope.goalContribution,
    groupContribution: baseScope.groupContribution,
    goal: baseScope.goal,
    group: baseScope.group,
    async $transaction<T>(fn: (tx: PrismaTransactionScope) => Promise<T>): Promise<T> {
      const clone: typeof state = {
        accounts: new Map(Array.from(state.accounts.entries()).map(([k, v]) => [k, { ...v }])),
        transactions: new Map(
          Array.from(state.transactions.entries()).map(([k, v]) => [k, { ...v }]),
        ),
        goals: new Map(Array.from(state.goals.entries()).map(([k, v]) => [k, { ...v }])),
        goalContributions: state.goalContributions.map((item) => ({ ...item })),
        groups: new Map(Array.from(state.groups.entries()).map(([k, v]) => [k, { ...v }])),
        groupContributions: state.groupContributions.map((item) => ({ ...item })),
      };
      const result = await fn(buildScope(clone));
      // Commit atômico somente se a callback não lançar erro
      state.accounts = clone.accounts;
      state.transactions = clone.transactions;
      state.goals = clone.goals;
      state.goalContributions = clone.goalContributions;
      state.groups = clone.groups;
      state.groupContributions = clone.groupContributions;
      return result;
    },
  };

  return { state, client };
}

function makeTxRow(id: string, amount: number, userId = ownerId): StoredTxRow {
  const now = new Date("2026-12-16T12:00:00.000Z");
  return {
    id,
    userId,
    accountId,
    categoryId: null,
    description: "Contribuição teste",
    amount,
    type: TransactionType.EXPENSE,
    status: TransactionStatus.CONFIRMED,
    transactionDate: new Date("2026-12-16T00:00:00.000Z"),
    notes: null,
    confirmedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

test("softDelete estorna contribuição de Meta ativa e preserva completedAt de Meta concluída", async () => {
  const { state, client } = createTransactionalPrismaMock();
  const repo = new PrismaTransactionRepository(client);

  const txActiveId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const txCompletedId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
  const goalActiveId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
  const goalCompletedId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
  const completedAt = new Date("2026-12-10T10:00:00.000Z");

  state.transactions.set(txActiveId, makeTxRow(txActiveId, 150));
  state.transactions.set(txCompletedId, makeTxRow(txCompletedId, 500));

  state.goals.set(goalActiveId, {
    id: goalActiveId,
    name: "Reserva",
    status: "ACTIVE",
    currentAmount: 100, // menor que 150 para validar piso 0
    completedAt: null,
  });
  state.goals.set(goalCompletedId, {
    id: goalCompletedId,
    name: "Notebook",
    status: "COMPLETED",
    currentAmount: 1000,
    completedAt,
  });

  state.goalContributions.push(
    {
      id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
      goalId: goalActiveId,
      userId: ownerId,
      accountId,
      kind: "CONTRIBUTION",
      transactionId: txActiveId,
      reversedContributionId: null,
      amount: 150,
      description: "Aporte",
      contributedAt: new Date("2026-12-15T00:00:00.000Z"),
    },
    {
      id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2",
      goalId: goalCompletedId,
      userId: ownerId,
      accountId,
      kind: "CONTRIBUTION",
      transactionId: txCompletedId,
      reversedContributionId: null,
      amount: 500,
      description: "Aporte final",
      contributedAt: new Date("2026-12-10T00:00:00.000Z"),
    },
  );

  // Meta ativa: estorno cria REVERSAL e aplica piso 0
  const tx1 = TransactionMapper.toEntity(makeTxRow(txActiveId, 150));
  tx1.softDelete();
  assert.equal(await repo.softDelete(tx1), true);
  assert.equal(state.goals.get(goalActiveId)?.currentAmount, 0);
  const goal1Reversal = state.goalContributions.find(
    (c) => c.reversedContributionId === "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
  );
  assert.ok(goal1Reversal);
  assert.equal(goal1Reversal.kind, "REVERSAL");
  assert.equal(goal1Reversal.transactionId, null);
  assert.equal(goal1Reversal.amount, 150);

  // Meta concluída: reduz valor mas mantém status COMPLETED e completedAt intactos
  const tx2 = TransactionMapper.toEntity(makeTxRow(txCompletedId, 500));
  tx2.softDelete();
  assert.equal(await repo.softDelete(tx2), true);
  const completedGoal = state.goals.get(goalCompletedId)!;
  assert.equal(completedGoal.currentAmount, 500);
  assert.equal(completedGoal.status, "COMPLETED");
  assert.equal(completedGoal.completedAt?.toISOString(), completedAt.toISOString());
  assert.equal(state.accounts.get(accountId)?.currentBalance, 1650);
});

test("softDelete estorna contribuição de Grupo ativo e bloqueia com 409 + rollback em Grupo encerrado/cancelado", async () => {
  const { state, client } = createTransactionalPrismaMock();
  const repo = new PrismaTransactionRepository(client);

  const txActiveGroupId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
  const txClosedGroupId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2";
  const groupActiveId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1";
  const groupClosedId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2";

  state.transactions.set(txActiveGroupId, makeTxRow(txActiveGroupId, 200));
  state.transactions.set(txClosedGroupId, makeTxRow(txClosedGroupId, 300));

  state.groups.set(groupActiveId, {
    id: groupActiveId,
    name: "Viagem",
    status: "ACTIVE",
    amount: 450,
  });
  state.groups.set(groupClosedId, {
    id: groupClosedId,
    name: "Churrasco Encerrado",
    status: "COMPLETED",
    amount: 300,
  });

  state.groupContributions.push(
    {
      id: "ffffffff-ffff-4fff-8fff-fffffffffff1",
      groupId: groupActiveId,
      userId: ownerId,
      accountId,
      kind: "CONTRIBUTION",
      transactionId: txActiveGroupId,
      reversedContributionId: null,
      amount: 200,
      description: "Parte 1",
      contributedAt: new Date("2026-12-14T00:00:00.000Z"),
    },
    {
      id: "ffffffff-ffff-4fff-8fff-fffffffffff2",
      groupId: groupClosedId,
      userId: ownerId,
      accountId,
      kind: "CONTRIBUTION",
      transactionId: txClosedGroupId,
      reversedContributionId: null,
      amount: 300,
      description: "Fechado",
      contributedAt: new Date("2026-12-14T00:00:00.000Z"),
    },
  );

  // Grupo ativo -> estorna com sucesso
  const txActive = TransactionMapper.toEntity(makeTxRow(txActiveGroupId, 200));
  txActive.softDelete();
  assert.equal(await repo.softDelete(txActive), true);
  assert.equal(state.groups.get(groupActiveId)?.amount, 250);
  const groupReversal = state.groupContributions.find(
    (c) => c.reversedContributionId === "ffffffff-ffff-4fff-8fff-fffffffffff1",
  );
  assert.ok(groupReversal);
  assert.equal(groupReversal.kind, "REVERSAL");
  assert.equal(groupReversal.transactionId, null);

  // Grupo encerrado -> 409 Conflict e rollback completo
  const balanceBeforeClosedAttempt = state.accounts.get(accountId)!.currentBalance;
  const txClosed = TransactionMapper.toEntity(makeTxRow(txClosedGroupId, 300));
  txClosed.softDelete();
  await assert.rejects(
    () => repo.softDelete(txClosed),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
  assert.equal(state.transactions.get(txClosedGroupId)?.deletedAt, null);
  assert.equal(state.accounts.get(accountId)?.currentBalance, balanceBeforeClosedAttempt);
  assert.equal(state.groups.get(groupClosedId)?.amount, 300);
});

test("rotas GET /deletion-impact e DELETE /api/v1/transactions/:id retornam 401, 404, 200 e 409 corretamente", async () => {
  const { state, client } = createTransactionalPrismaMock();
  const txRepo = new PrismaTransactionRepository(client);
  const service = new TransactionsService(
    txRepo,
    {} as AccountsService,
    {} as CategoriesService,
    noopLogger,
  );

  const txPlainId = "12121212-1212-4212-8212-121212121211";
  const txGoalCompletedId = "12121212-1212-4212-8212-121212121212";
  const txGroupCancelledId = "12121212-1212-4212-8212-121212121213";
  const txOtherUserId = "12121212-1212-4212-8212-121212121214";

  state.transactions.set(txPlainId, makeTxRow(txPlainId, 80));
  state.transactions.set(txGoalCompletedId, makeTxRow(txGoalCompletedId, 400));
  state.transactions.set(txGroupCancelledId, makeTxRow(txGroupCancelledId, 250));
  state.transactions.set(txOtherUserId, makeTxRow(txOtherUserId, 100, otherUserId));

  state.goals.set("99999999-9999-4999-8999-999999999991", {
    id: "99999999-9999-4999-8999-999999999991",
    name: "Meta Concluída",
    status: "COMPLETED",
    currentAmount: 400,
    completedAt: new Date("2026-12-12T00:00:00.000Z"),
  });
  state.goalContributions.push({
    id: "88888888-8888-4888-8888-888888888881",
    goalId: "99999999-9999-4999-8999-999999999991",
    userId: ownerId,
    accountId,
    kind: "CONTRIBUTION",
    transactionId: txGoalCompletedId,
    reversedContributionId: null,
    amount: 400,
    description: "Meta",
    contributedAt: new Date("2026-12-12T00:00:00.000Z"),
  });

  state.groups.set("99999999-9999-4999-8999-999999999992", {
    id: "99999999-9999-4999-8999-999999999992",
    name: "Grupo Cancelado",
    status: "CANCELLED",
    amount: 250,
  });
  state.groupContributions.push({
    id: "88888888-8888-4888-8888-888888888882",
    groupId: "99999999-9999-4999-8999-999999999992",
    userId: ownerId,
    accountId,
    kind: "CONTRIBUTION",
    transactionId: txGroupCancelledId,
    reversedContributionId: null,
    amount: 250,
    description: "Grupo",
    contributedAt: new Date("2026-12-12T00:00:00.000Z"),
  });

  const jwtProvider = new JsonWebTokenProvider("segredo-reversals-http", "minha-carteira-api");
  const ownerToken = await jwtProvider.signAccessToken({ userId: ownerId, sessionId: ownerSessionId });
  const csrfToken = createCsrfToken();

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (sid) =>
      sid === ownerSessionId ? ({ id: ownerSessionId, userId: ownerId } as never) : null,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };
  const userService = {
    findActiveUserById: async (uid: string) => ({
      id: uid,
      role: "USER",
      capabilities: [],
      status: UserStatus.ACTIVE,
    }),
  } as unknown as UserService;

  const router = createTransactionsRouter(
    service,
    jwtProvider,
    refreshTokenRepository,
    userService,
    [origin],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    transactionsRouter: router,
    allowedOrigins: [origin],
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1/transactions`;
  const ownerCookie = `${AUTH_COOKIE_NAMES.access}=${ownerToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;

  try {
    // 401 sem autenticação
    assert.equal((await fetch(`${baseUrl}/${txPlainId}/deletion-impact`)).status, 401);

    // 404 para transação de outro usuário
    assert.equal(
      (
        await fetch(`${baseUrl}/${txOtherUserId}/deletion-impact`, {
          headers: { cookie: ownerCookie },
        })
      ).status,
      404,
    );

    // 200 para transação comum
    const plainRes = await fetch(`${baseUrl}/${txPlainId}/deletion-impact`, {
      headers: { cookie: ownerCookie },
    });
    assert.equal(plainRes.status, 200);
    const plainBody = (await plainRes.json()) as {
      data: { hasLinkedContribution: boolean; canDelete: boolean };
    };
    assert.equal(plainBody.data.hasLinkedContribution, false);
    assert.equal(plainBody.data.canDelete, true);

    // 200 para meta concluída -> canDelete true + goalRemainsCompleted true
    const goalRes = await fetch(`${baseUrl}/${txGoalCompletedId}/deletion-impact`, {
      headers: { cookie: ownerCookie },
    });
    assert.equal(goalRes.status, 200);
    const goalBody = (await goalRes.json()) as {
      data: {
        hasLinkedContribution: boolean;
        canDelete: boolean;
        linkedContribution: { targetType: string; goalRemainsCompleted: boolean };
      };
    };
    assert.equal(goalBody.data.hasLinkedContribution, true);
    assert.equal(goalBody.data.canDelete, true);
    assert.equal(goalBody.data.linkedContribution.targetType, "GOAL");
    assert.equal(goalBody.data.linkedContribution.goalRemainsCompleted, true);

    // 200 para grupo cancelado -> canDelete false + blockReason
    const groupRes = await fetch(`${baseUrl}/${txGroupCancelledId}/deletion-impact`, {
      headers: { cookie: ownerCookie },
    });
    assert.equal(groupRes.status, 200);
    const groupBody = (await groupRes.json()) as {
      data: { canDelete: boolean; blockReason: string | null };
    };
    assert.equal(groupBody.data.canDelete, false);
    assert.ok(groupBody.data.blockReason);

    // DELETE no grupo cancelado -> 409
    const delGroupRes = await fetch(`${baseUrl}/${txGroupCancelledId}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie, origin, "x-csrf-token": csrfToken },
    });
    assert.equal(delGroupRes.status, 409);

    // DELETE na meta concluída -> 204
    const delGoalRes = await fetch(`${baseUrl}/${txGoalCompletedId}`, {
      method: "DELETE",
      headers: { cookie: ownerCookie, origin, "x-csrf-token": csrfToken },
    });
    assert.equal(delGoalRes.status, 204);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("getSeriesByGoal e getSeriesByGroup subtraem REVERSAL ('down') com piso 0 no acumulado", async () => {
  const goalSeriesPrisma = {
    goalContribution: {
      findMany: async () => [
        {
          amount: "300.00",
          kind: GoalContributionKind.CONTRIBUTION,
          contributedAt: new Date("2026-12-10T12:00:00.000Z"),
        },
        {
          amount: "200.00",
          kind: GoalContributionKind.CONTRIBUTION,
          contributedAt: new Date("2026-12-12T12:00:00.000Z"),
        },
        {
          amount: "300.00",
          kind: GoalContributionKind.REVERSAL,
          contributedAt: new Date("2026-12-14T12:00:00.000Z"),
        },
      ],
    },
  } as unknown as PrismaClient;

  const goalRepo = new PrismaGoalContributionRepository(goalSeriesPrisma);
  const goalSeries = await goalRepo.getSeriesByGoal("goal-1", ownerId);
  assert.deepEqual(goalSeries, [
    { date: "2026-12-10", totalAmount: 300, cumulativeAmount: 300 },
    { date: "2026-12-12", totalAmount: 200, cumulativeAmount: 500 },
    { date: "2026-12-14", totalAmount: -300, cumulativeAmount: 200 },
  ]);

  const groupSeriesPrisma = {
    groupContribution: {
      findMany: async () => [
        {
          amount: "150.00",
          kind: GroupContributionKind.CONTRIBUTION,
          contributedAt: new Date("2026-12-10T12:00:00.000Z"),
        },
        {
          amount: "200.00",
          kind: GroupContributionKind.REVERSAL,
          contributedAt: new Date("2026-12-11T12:00:00.000Z"),
        },
      ],
    },
  } as unknown as PrismaClient;

  const groupRepo = new PrismaGroupContributionRepository(groupSeriesPrisma);
  const groupSeries = await groupRepo.getSeriesByGroup("group-1");
  assert.deepEqual(groupSeries, [
    { date: "2026-12-10", totalAmount: 150, cumulativeAmount: 150 },
    { date: "2026-12-11", totalAmount: -200, cumulativeAmount: 0 },
  ]);
});

test("softDelete usa Prisma.sql atômico com GREATEST(0, ...) quando tx.$executeRaw está disponível e lança 409 se grupo não estiver ACTIVE", async () => {
  const { state, client } = createTransactionalPrismaMock();

  const txGoalId = "13131313-1313-4313-8313-131313131311";
  const txGroupActiveId = "13131313-1313-4313-8313-131313131312";
  const txGroupRaceClosedId = "13131313-1313-4313-8313-131313131313";
  const goalId = "23232323-2323-4323-8323-232323232321";
  const groupActiveId = "23232323-2323-4323-8323-232323232322";
  const groupRaceId = "23232323-2323-4323-8323-232323232323";

  state.transactions.set(txGoalId, makeTxRow(txGoalId, 180));
  state.transactions.set(txGroupActiveId, makeTxRow(txGroupActiveId, 120));
  state.transactions.set(txGroupRaceClosedId, makeTxRow(txGroupRaceClosedId, 90));

  state.goals.set(goalId, {
    id: goalId,
    name: "Meta Atômica",
    status: "COMPLETED",
    currentAmount: 500,
    completedAt: new Date("2026-12-10T00:00:00.000Z"),
  });
  state.goalContributions.push({
    id: "34343434-3434-4434-8434-343434343431",
    goalId,
    userId: ownerId,
    accountId,
    kind: "CONTRIBUTION",
    transactionId: txGoalId,
    reversedContributionId: null,
    amount: 180,
    description: "Meta",
    contributedAt: new Date("2026-12-10T00:00:00.000Z"),
  });

  state.groups.set(groupActiveId, {
    id: groupActiveId,
    name: "Grupo Atômico",
    status: "ACTIVE",
    amount: 300,
  });
  state.groupContributions.push({
    id: "34343434-3434-4434-8434-343434343432",
    groupId: groupActiveId,
    userId: ownerId,
    accountId,
    kind: "CONTRIBUTION",
    transactionId: txGroupActiveId,
    reversedContributionId: null,
    amount: 120,
    description: "Grupo",
    contributedAt: new Date("2026-12-10T00:00:00.000Z"),
  });

  state.groups.set(groupRaceId, {
    id: groupRaceId,
    name: "Grupo Concorrido",
    status: "ACTIVE", // leitura inicial vê ACTIVE, mas UPDATE ... AND status = 'ACTIVE' retorna 0
    amount: 200,
  });
  state.groupContributions.push({
    id: "34343434-3434-4434-8434-343434343433",
    groupId: groupRaceId,
    userId: ownerId,
    accountId,
    kind: "CONTRIBUTION",
    transactionId: txGroupRaceClosedId,
    reversedContributionId: null,
    amount: 90,
    description: "Grupo concorrido",
    contributedAt: new Date("2026-12-10T00:00:00.000Z"),
  });

  const executedSql: Array<{ sql: string; values: readonly unknown[] }> = [];
  let simulateZeroAffectedOnGroup = false;

  const clientWithRaw: PrismaTransactionClient = {
    ...client,
    async $transaction<T>(fn: (tx: PrismaTransactionScope) => Promise<T>): Promise<T> {
      return client.$transaction(async (scope) => {
        const rawScope: PrismaTransactionScope = {
          ...scope,
          $executeRaw: (async (query: { strings?: readonly string[]; values?: readonly unknown[] }) => {
            const sqlText = (query.strings ?? []).join("?");
            const values = query.values ?? [];
            executedSql.push({ sql: sqlText, values });
            if (simulateZeroAffectedOnGroup && sqlText.includes('UPDATE "groups"')) {
              return 0;
            }
            return 1;
          }) as unknown as NonNullable<PrismaTransactionScope["$executeRaw"]>,
        };
        return fn(rawScope);
      });
    },
  };

  const repo = new PrismaTransactionRepository(clientWithRaw);

  // 1) Meta: executa UPDATE "goals" com GREATEST(0, ...)
  const txGoal = TransactionMapper.toEntity(makeTxRow(txGoalId, 180));
  txGoal.softDelete();
  assert.equal(await repo.softDelete(txGoal), true);
  assert.equal(executedSql.length, 1);
  assert.match(executedSql[0]!.sql, /UPDATE "goals"/);
  assert.match(executedSql[0]!.sql, /GREATEST\(0,\s*"current_amount"\s*-/);
  assert.equal(executedSql[0]!.values[0], "180.00");
  assert.equal(executedSql[0]!.values[2], goalId);
  assert.equal(executedSql[0]!.values[3], ownerId);

  // 2) Grupo ativo: executa UPDATE "groups" com GREATEST(0, ...) AND "status" = 'ACTIVE'
  const txGroupActive = TransactionMapper.toEntity(makeTxRow(txGroupActiveId, 120));
  txGroupActive.softDelete();
  assert.equal(await repo.softDelete(txGroupActive), true);
  assert.equal(executedSql.length, 2);
  assert.match(executedSql[1]!.sql, /UPDATE "groups"/);
  assert.match(executedSql[1]!.sql, /"status" = 'ACTIVE'/);
  assert.equal(executedSql[1]!.values[0], "120.00");
  assert.equal(executedSql[1]!.values[2], groupActiveId);

  // 3) Grupo encerrado concorrentemente (affectedRows === 0) -> 409 e rollback da transação
  simulateZeroAffectedOnGroup = true;
  const balanceBeforeRace = state.accounts.get(accountId)!.currentBalance;
  const txGroupRace = TransactionMapper.toEntity(makeTxRow(txGroupRaceClosedId, 90));
  txGroupRace.softDelete();
  await assert.rejects(
    () => repo.softDelete(txGroupRace),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
  assert.equal(state.transactions.get(txGroupRaceClosedId)?.deletedAt, null);
  assert.equal(state.accounts.get(accountId)?.currentBalance, balanceBeforeRace);
});

test("softDelete em TRANSFER confirmada vinculada a GoalContribution estorna origem, destino e meta atomicamente", async () => {
  const { client, state } = createTransactionalPrismaMock();
  const destAccountId = "66666666-6666-4666-8666-666666666666";
  const goalId = "99999999-9999-4999-8999-999999999999";
  const txTransferId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";

  state.accounts.set(accountId, { id: accountId, userId: ownerId, currentBalance: 700 });
  state.accounts.set(destAccountId, { id: destAccountId, userId: ownerId, currentBalance: 1300 });
  state.goals.set(goalId, {
    id: goalId,
    name: "Reserva de Emergência",
    status: "ACTIVE",
    currentAmount: 300,
    completedAt: null,
  });
  state.transactions.set(txTransferId, {
    id: txTransferId,
    userId: ownerId,
    accountId,
    categoryId: null,
    description: "Aporte via transferência",
    amount: 300,
    type: "TRANSFER",
    status: "CONFIRMED",
    transactionDate: new Date("2026-12-10T00:00:00.000Z"),
    notes: null,
    confirmedAt: new Date("2026-12-10T10:00:00.000Z"),
    createdAt: new Date("2026-12-10T10:00:00.000Z"),
    updatedAt: new Date("2026-12-10T10:00:00.000Z"),
    deletedAt: null,
  });
  state.goalContributions.push({
    id: "77777777-7777-4777-8777-777777777778",
    goalId,
    userId: ownerId,
    accountId,
    kind: "CONTRIBUTION",
    transactionId: txTransferId,
    reversedContributionId: null,
    amount: 300,
    description: "Aporte híbrido",
    contributedAt: new Date("2026-12-10T00:00:00.000Z"),
  });

  const repo = new PrismaTransactionRepository(client);
  const transferEntity = TransactionMapper.toEntity({
    ...state.transactions.get(txTransferId)!,
    destinationAccountId: destAccountId,
  });
  transferEntity.softDelete();

  assert.equal(await repo.softDelete(transferEntity), true);
  assert.equal(state.accounts.get(accountId)?.currentBalance, 1000);
  assert.equal(state.accounts.get(destAccountId)?.currentBalance, 1000);
  assert.equal(state.goals.get(goalId)?.currentAmount, 0);
  assert.equal(
    state.goalContributions.filter((c) => c.kind === "REVERSAL").length,
    1,
  );
});
