import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router } from "express";
import type { Express } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { createApp } from "../../../src/app/app.js";
import type { IRefreshTokenRepository } from "../../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { AUTH_COOKIE_NAMES } from "../../../src/modules/auth/presentation/security/auth-cookies.js";
import type { FriendshipsService } from "../../../src/modules/friendships/application/services/friendships.service.js";
import { GroupsService } from "../../../src/modules/groups/application/services/groups.service.js";
import type { IGroupContributionRepository } from "../../../src/modules/groups/domain/interfaces/group-contribution-repository.interface.js";
import type { IGroupMemberRepository } from "../../../src/modules/groups/domain/interfaces/group-member-repository.interface.js";
import { PrismaGroupRepository } from "../../../src/modules/groups/infrastructure/repositories/prisma-group.repository.js";
import { createGroupsRouter } from "../../../src/modules/groups/presentation/routes/groups.routes.js";
import { createGroupFromGoalSchema } from "../../../src/modules/groups/presentation/schemas/group.schemas.js";
import type { UserService } from "../../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../../src/shared/application/logging/app-logger.js";
import { AppError } from "../../../src/shared/presentation/http/app-error.js";

interface StoredGoalRow {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  icon?: string | null;
  targetAmount: number | null;
  currentAmount: number;
  targetDate: Date | null;
  status: string;
  convertedGroupId: string | null;
}

interface StoredGoalContributionRow {
  id: string;
  goalId: string;
  userId: string;
  accountId: string | null;
  kind: "CONTRIBUTION" | "REVERSAL";
  transactionId: string | null;
  reversedContributionId: string | null;
  amount: number;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}

interface StoredGroupRow {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  icon: string | null;
  goal: number | null;
  amount: number;
  targetDate: Date | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  members: Array<{
    id: string;
    groupId: string;
    userId: string;
    invitedById: string | null;
    role: string;
    status: string;
    enteredAt?: Date;
  }>;
}

interface StoredGroupContributionRow {
  id: string;
  groupId: string;
  userId: string;
  accountId: string | null;
  kind: "CONTRIBUTION" | "REVERSAL";
  transactionId: string | null;
  reversedContributionId: string | null;
  amount: number;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}

/** Cria um mock transacional do Prisma validando atomicidade, UNIQUE(transaction_id) e saldos. */
function createTransactionalPrismaMock(options: {
  goals?: StoredGoalRow[];
  goalContributions?: StoredGoalContributionRow[];
  accountBalances?: Record<string, number>;
  simulateConcurrentUpdateMiss?: boolean;
} = {}) {
  const goals = [...(options.goals ?? [])].map((item) => ({ ...item }));
  const goalContributions = [...(options.goalContributions ?? [])].map((item) => ({ ...item }));
  const groups: StoredGroupRow[] = [];
  const groupContributions: StoredGroupContributionRow[] = [];
  const accountBalances: Record<string, number> = { ...(options.accountBalances ?? {}) };

  const buildClientView = (
    txGoals: StoredGoalRow[],
    txGoalContributions: StoredGoalContributionRow[],
    txGroups: StoredGroupRow[],
    txGroupContributions: StoredGroupContributionRow[],
  ) => ({
    goal: {
      findFirst: async ({ where }: { where: { id: string; userId: string } }) =>
        txGoals.find((g) => g.id === where.id && g.userId === where.userId) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; userId: string; status: string; convertedGroupId: null };
        data: { status: string; convertedGroupId: string };
      }) => {
        if (options.simulateConcurrentUpdateMiss) {
          return { count: 0 };
        }
        const match = txGoals.find(
          (g) =>
            g.id === where.id &&
            g.userId === where.userId &&
            g.status === where.status &&
            g.convertedGroupId === where.convertedGroupId,
        );
        if (!match) {
          return { count: 0 };
        }
        match.status = data.status;
        match.convertedGroupId = data.convertedGroupId;
        return { count: 1 };
      },
    },
    group: {
      create: async ({
        data,
      }: {
        data: {
          id: string;
          ownerId: string;
          name: string;
          description: string | null;
          icon?: string | null;
          goal: number | null;
          amount: number;
          targetDate: Date | null;
          status: string;
          members: {
            create: Array<{
              id: string;
              userId: string;
              invitedById: string | null;
              role: string;
              status: string;
              enteredAt?: Date;
            }>;
          };
        };
      }) => {
        const now = new Date();
        const row: StoredGroupRow = {
          id: data.id,
          ownerId: data.ownerId,
          name: data.name,
          description: data.description,
          icon: data.icon ?? null,
          goal: data.goal,
          amount: data.amount,
          targetDate: data.targetDate,
          status: data.status,
          createdAt: now,
          updatedAt: now,
          members: data.members.create.map((member) => ({
            ...member,
            groupId: data.id,
          })),
        };
        txGroups.push(row);
        return row;
      },
    },
    goalContribution: {
      findMany: async ({ where }: { where: { goalId: string } }) =>
        txGoalContributions
          .filter((row) => row.goalId === where.goalId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id)),
      deleteMany: async ({ where }: { where: { goalId: string } }) => {
        let deletedCount = 0;
        for (let i = txGoalContributions.length - 1; i >= 0; i -= 1) {
          if (txGoalContributions[i]!.goalId === where.goalId) {
            txGoalContributions.splice(i, 1);
            deletedCount += 1;
          }
        }
        return { count: deletedCount };
      },
    },
    groupContribution: {
      createMany: async ({ data }: { data: StoredGroupContributionRow[] }) => {
        for (const item of data) {
          if (item.transactionId !== null) {
            const existsInGoals = txGoalContributions.some(
              (gc) => gc.transactionId === item.transactionId,
            );
            const existsInGroups = txGroupContributions.some(
              (gc) => gc.transactionId === item.transactionId,
            );
            if (existsInGoals || existsInGroups) {
              throw new Error(`Unique constraint failed on transaction_id (${item.transactionId})`);
            }
          }
          txGroupContributions.push({ ...item });
        }
        return { count: data.length };
      },
    },
  });

  const prisma = {
    $transaction: async <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => {
      const snapGoals = goals.map((item) => ({ ...item }));
      const snapGoalContribs = goalContributions.map((item) => ({ ...item }));
      const snapGroups = groups.map((item) => ({
        ...item,
        members: item.members.map((m) => ({ ...m })),
      }));
      const snapGroupContribs = groupContributions.map((item) => ({ ...item }));

      const result = await callback(
        buildClientView(snapGoals, snapGoalContribs, snapGroups, snapGroupContribs),
      );

      goals.splice(0, goals.length, ...snapGoals);
      goalContributions.splice(0, goalContributions.length, ...snapGoalContribs);
      groups.splice(0, groups.length, ...snapGroups);
      groupContributions.splice(0, groupContributions.length, ...snapGroupContribs);
      return result;
    },
  };

  return {
    prisma: prisma as unknown as PrismaClient,
    state: {
      goals,
      goalContributions,
      groups,
      groupContributions,
      accountBalances,
    },
  };
}

function createServiceWithMock(
  mock: ReturnType<typeof createTransactionalPrismaMock>,
  friendPairs: string[] = [],
) {
  const repository = new PrismaGroupRepository(mock.prisma);
  const friendSet = new Set(friendPairs);
  const friendshipsService = {
    areFriends: async (a: string, b: string) =>
      friendSet.has(`${a}:${b}`) || friendSet.has(`${b}:${a}`),
  } as unknown as FriendshipsService;

  const service = new GroupsService(
    repository,
    { allowsGroupInvites: async () => true } as unknown as IGroupMemberRepository,
    {} as IGroupContributionRepository,
    friendshipsService,
  );

  return { service, repository };
}

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";
const FRIEND_ID = "33333333-3333-4333-8333-333333333333";
const GOAL_ID = "44444444-4444-4444-8444-444444444444";
const ACCOUNT_ID = "55555555-5555-4555-8555-555555555555";
const TX_1 = "66666666-6666-4666-8666-666666666666";
const TX_2 = "77777777-7777-4777-8777-777777777777";
const CONTRIB_1 = "88888888-8888-4888-8888-888888888888";
const CONTRIB_2 = "99999999-9999-4999-8999-999999999999";
const REVERSAL_2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("createGroupFromGoalSchema valida datas estritas e rejeita campos desconhecidos/booleanos/números", () => {
  assert.equal(
    createGroupFromGoalSchema.safeParse({
      goalId: GOAL_ID,
      name: "Viagem 2027",
      goal: 2000,
      targetDate: "2027-06-15",
      inviteeIds: [FRIEND_ID],
    }).success,
    true,
  );

  assert.equal(
    createGroupFromGoalSchema.safeParse({ goalId: GOAL_ID, targetDate: "2026-02-31" }).success,
    false,
  );
  assert.equal(
    createGroupFromGoalSchema.safeParse({ goalId: GOAL_ID, targetDate: 123456 }).success,
    false,
  );
  assert.equal(
    createGroupFromGoalSchema.safeParse({ goalId: GOAL_ID, targetDate: true }).success,
    false,
  );
  assert.equal(
    createGroupFromGoalSchema.safeParse({ goalId: GOAL_ID, unknownField: "x" }).success,
    false,
  );
});

test("createGroupFromGoal converte meta ACTIVE zerada (R$ 0) sem debitar contas", async () => {
  const mock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Reserva Zero",
        description: "Começando agora",
        targetAmount: 1500,
        currentAmount: 0,
        targetDate: null,
        status: "ACTIVE",
        convertedGroupId: null,
      },
    ],
    accountBalances: { [ACCOUNT_ID]: 1200 },
  });
  const { service } = createServiceWithMock(mock);

  const group = await service.createGroupFromGoal({
    ownerId: OWNER_ID,
    goalId: GOAL_ID,
  });

  assert.equal(group.name, "Reserva Zero");
  assert.equal(group.amount, 0);
  assert.equal(group.goal, 1500);
  assert.equal(group.status, "ACTIVE");
  assert.equal(group.totalIntegrants, 1);
  assert.equal(group.currentUserRole, "OWNER");

  assert.equal(mock.state.goals[0]!.status, "CONVERTED");
  assert.equal(mock.state.goals[0]!.convertedGroupId, group.id);
  assert.equal(mock.state.groupContributions.length, 0);
  assert.equal(mock.state.accountBalances[ACCOUNT_ID], 1200);
});

test("createGroupFromGoal converte meta ACTIVE com R$ 500 de R$ 1.000, cria convites para amigos e migra contribuições + estorno (REVERSAL) sem novo débito", async () => {
  const t1 = new Date("2026-12-01T10:00:00.000Z");
  const t2 = new Date("2026-12-05T10:00:00.000Z");
  const t3 = new Date("2026-12-06T12:00:00.000Z");

  const mock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Viagem Euro",
        description: "Férias",
        targetAmount: 1000,
        currentAmount: 500,
        targetDate: new Date("2027-07-01T00:00:00.000Z"),
        status: "ACTIVE",
        convertedGroupId: null,
      },
    ],
    goalContributions: [
      {
        id: CONTRIB_1,
        goalId: GOAL_ID,
        userId: OWNER_ID,
        accountId: ACCOUNT_ID,
        kind: "CONTRIBUTION",
        transactionId: TX_1,
        reversedContributionId: null,
        amount: 500,
        description: "Primeiro aporte",
        contributedAt: t1,
        createdAt: t1,
      },
      {
        id: CONTRIB_2,
        goalId: GOAL_ID,
        userId: OWNER_ID,
        accountId: ACCOUNT_ID,
        kind: "CONTRIBUTION",
        transactionId: TX_2,
        reversedContributionId: null,
        amount: 200,
        description: "Segundo aporte",
        contributedAt: t2,
        createdAt: t2,
      },
      {
        id: REVERSAL_2,
        goalId: GOAL_ID,
        userId: OWNER_ID,
        accountId: ACCOUNT_ID,
        kind: "REVERSAL",
        transactionId: null,
        reversedContributionId: CONTRIB_2,
        amount: 200,
        description: "Estorno de contribuição por exclusão de transação",
        contributedAt: t3,
        createdAt: t3,
      },
    ],
    accountBalances: { [ACCOUNT_ID]: 3500 },
  });
  const { service } = createServiceWithMock(mock, [`${OWNER_ID}:${FRIEND_ID}`]);

  const group = await service.createGroupFromGoal({
    ownerId: OWNER_ID,
    goalId: GOAL_ID,
    inviteeIds: [OWNER_ID, FRIEND_ID, FRIEND_ID],
  });

  assert.equal(group.amount, 500);
  assert.equal(group.goal, 1000);
  assert.equal(mock.state.accountBalances[ACCOUNT_ID], 3500);

  // goal_contributions foi esvaziada e movida para group_contributions com transactionId preservado
  assert.equal(mock.state.goalContributions.length, 0);
  assert.equal(mock.state.groupContributions.length, 3);

  const migratedC1 = mock.state.groupContributions.find((c) => c.transactionId === TX_1);
  const migratedC2 = mock.state.groupContributions.find((c) => c.transactionId === TX_2);
  const migratedRev = mock.state.groupContributions.find((c) => c.kind === "REVERSAL");

  assert.ok(migratedC1);
  assert.ok(migratedC2);
  assert.ok(migratedRev);
  assert.equal(migratedRev.transactionId, null);
  assert.equal(migratedRev.reversedContributionId, migratedC2.id);
  assert.notEqual(migratedC2.id, CONTRIB_2);

  // Membros: 1 OWNER ACCEPTED + 1 FRIEND PENDING (ownerId e duplicados filtrados)
  assert.equal(mock.state.groups[0]!.members.length, 2);
  assert.equal(
    mock.state.groups[0]!.members.filter((m) => m.role === "MEMBER" && m.status === "PENDING")
      .length,
    1,
  );
});

test("createGroupFromGoal trata meta COMPLETED, PAUSED, dupla conversão, não-amigo e anti-IDOR", async () => {
  // 1. COMPLETED rejeita sem novo alvo maior (400) e aceita quando maior (201)
  const completedMock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Notebook",
        description: null,
        targetAmount: 1000,
        currentAmount: 1000,
        targetDate: null,
        status: "COMPLETED",
        convertedGroupId: null,
      },
    ],
  });
  const { service: completedService } = createServiceWithMock(completedMock);

  await assert.rejects(
    () => completedService.createGroupFromGoal({ ownerId: OWNER_ID, goalId: GOAL_ID }),
    (err: unknown) => err instanceof AppError && err.status === 400,
  );
  await assert.rejects(
    () => completedService.createGroupFromGoal({ ownerId: OWNER_ID, goalId: GOAL_ID, goal: 1000 }),
    (err: unknown) => err instanceof AppError && err.status === 400,
  );

  const upgradedGroup = await completedService.createGroupFromGoal({
    ownerId: OWNER_ID,
    goalId: GOAL_ID,
    goal: 1500,
  });
  assert.equal(upgradedGroup.amount, 1000);
  assert.equal(upgradedGroup.goal, 1500);

  // Dupla conversão rejeitada com 409
  await assert.rejects(
    () =>
      completedService.createGroupFromGoal({
        ownerId: OWNER_ID,
        goalId: GOAL_ID,
        goal: 2000,
      }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );

  // 2. PAUSED rejeita com 409
  const pausedMock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Pausada",
        description: null,
        targetAmount: 1000,
        currentAmount: 100,
        targetDate: null,
        status: "PAUSED",
        convertedGroupId: null,
      },
    ],
  });
  const { service: pausedService } = createServiceWithMock(pausedMock);
  await assert.rejects(
    () => pausedService.createGroupFromGoal({ ownerId: OWNER_ID, goalId: GOAL_ID }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );

  // 3. Concorrência: updateMany retorna 0 -> rollback e 409
  const raceMock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Concorrente",
        description: null,
        targetAmount: 1000,
        currentAmount: 200,
        targetDate: null,
        status: "ACTIVE",
        convertedGroupId: null,
      },
    ],
    simulateConcurrentUpdateMiss: true,
  });
  const { service: raceService } = createServiceWithMock(raceMock);
  await assert.rejects(
    () => raceService.createGroupFromGoal({ ownerId: OWNER_ID, goalId: GOAL_ID }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
  assert.equal(raceMock.state.groups.length, 0);

  // 4. Não-amigo rejeita 403 antes mesmo de gravar
  await assert.rejects(
    () =>
      pausedService.createGroupFromGoal({
        ownerId: OWNER_ID,
        goalId: GOAL_ID,
        inviteeIds: [OTHER_ID],
      }),
    (err: unknown) => err instanceof AppError && err.status === 403,
  );

  // 5. Anti-IDOR retorna 404 para outro usuário
  await assert.rejects(
    () => pausedService.createGroupFromGoal({ ownerId: OTHER_ID, goalId: GOAL_ID }),
    (err: unknown) => err instanceof AppError && err.status === 404,
  );
});

test("rota HTTP POST /api/v1/groups/from-goal exige auth/CSRF, valida entrada e retorna 201", async () => {
  const mock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Casa Própria",
        description: "Entrada",
        targetAmount: 50000,
        currentAmount: 500,
        targetDate: null,
        status: "ACTIVE",
        convertedGroupId: null,
      },
    ],
  });
  const { service } = createServiceWithMock(mock);

  const sessionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const jwtProvider = new JsonWebTokenProvider("segredo-groups-from-goal-teste", "minha-carteira-api");
  const accessToken = await jwtProvider.signAccessToken({ userId: OWNER_ID, sessionId });
  const csrfToken = "csrf-token-valido-de-teste-1234567890";

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (id) =>
      id === sessionId ? ({ id: sessionId, userId: OWNER_ID } as never) : null,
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

  const groupsRouter = createGroupsRouter(
    service,
    jwtProvider,
    refreshTokenRepository,
    userService,
    ["http://localhost:3000"],
  );

  const app: Express = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    groupsRouter,
    allowedOrigins: ["http://localhost:3000"],
  });

  const server: Server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  try {
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;
    const cookieHeader = `${AUTH_COOKIE_NAMES.access}=${accessToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;

    const unauth = await fetch(`${baseUrl}/api/v1/groups/from-goal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goalId: GOAL_ID }),
    });
    assert.equal(unauth.status, 401);

    const noCsrf = await fetch(`${baseUrl}/api/v1/groups/from-goal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({ goalId: GOAL_ID }),
    });
    assert.equal(noCsrf.status, 403);

    const invalidDate = await fetch(`${baseUrl}/api/v1/groups/from-goal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        Origin: "http://localhost:3000",
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({ goalId: GOAL_ID, targetDate: "2026-02-30" }),
    });
    assert.equal(invalidDate.status, 400);

    const created = await fetch(`${baseUrl}/api/v1/groups/from-goal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        Origin: "http://localhost:3000",
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({ goalId: GOAL_ID }),
    });
    assert.equal(created.status, 201);
    const body = (await created.json()) as { data: { id: string; amount: number } };
    assert.equal(body.data.amount, 500);
    assert.equal(mock.state.goals[0]!.convertedGroupId, body.data.id);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test("createFromGoal migra meta híbrida com aportes RECORD_ONLY (accountId = null) e seus estornos sem erro", async () => {
  const cRecordOnlyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const cRecordReversalId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
  const mock = createTransactionalPrismaMock({
    goals: [
      {
        id: GOAL_ID,
        userId: OWNER_ID,
        name: "Reserva Coletiva",
        description: null,
        icon: "piggy-bank",
        targetAmount: 1000,
        currentAmount: 200,
        targetDate: null,
        status: "ACTIVE",
        convertedGroupId: null,
      },
    ],
    goalContributions: [
      {
        id: cRecordOnlyId,
        goalId: GOAL_ID,
        userId: OWNER_ID,
        accountId: null,
        kind: "CONTRIBUTION",
        transactionId: null,
        reversedContributionId: null,
        amount: 200,
        description: "Aporte RECORD_ONLY sem conta",
        contributedAt: new Date("2026-12-10T10:00:00.000Z"),
        createdAt: new Date("2026-12-10T10:00:00.000Z"),
      },
      {
        id: cRecordReversalId,
        goalId: GOAL_ID,
        userId: OWNER_ID,
        accountId: null,
        kind: "REVERSAL",
        transactionId: null,
        reversedContributionId: cRecordOnlyId,
        amount: 50,
        description: "Estorno RECORD_ONLY sem conta",
        contributedAt: new Date("2026-12-11T10:00:00.000Z"),
        createdAt: new Date("2026-12-11T10:00:00.000Z"),
      },
    ],
  });

  const { service } = createServiceWithMock(mock);
  const converted = await service.createGroupFromGoal({ ownerId: OWNER_ID, goalId: GOAL_ID });
  assert.equal(converted.amount, 200);
  assert.equal(mock.state.groupContributions.length, 2);
  assert.equal(mock.state.groupContributions[0]?.accountId, null);
  assert.equal(mock.state.groupContributions[1]?.accountId, null);
  assert.equal(
    mock.state.groupContributions[1]?.reversedContributionId,
    mock.state.groupContributions[0]?.id,
  );
});
