import assert from "node:assert/strict";
import test from "node:test";
import { UserOnboardingService } from "../../src/modules/users/application/services/user-onboarding.service.js";
import { OnboardingGoal, OnboardingStepKey } from "../../src/modules/users/domain/enums/users.enums.js";
import type {
  IUserOnboardingRepository,
  OnboardingProgressCounts,
  UserOnboardingPatchData,
  UserOnboardingRecord,
} from "../../src/modules/users/domain/interfaces/user-onboarding-repository.interface.js";
import {
  PrismaUserOnboardingRepository,
  type PrismaUserOnboardingClient,
} from "../../src/modules/users/infrastructure/repositories/prisma-user-onboarding.repository.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

const userId = "11111111-1111-4111-8111-111111111111";

class MemoryOnboardingRepo implements IUserOnboardingRepository {
  record: UserOnboardingRecord | null = null;
  counts: OnboardingProgressCounts = {
    accountsCount: 0,
    transactionsCount: 0,
    recurringCount: 0,
    budgetsCount: 0,
    goalsCount: 0,
    groupsOrFriendsCount: 0,
  };

  async findByUserId(id: string): Promise<UserOnboardingRecord | null> {
    return this.record?.userId === id ? { ...this.record } : null;
  }

  async upsertPatch(
    id: string,
    patch: UserOnboardingPatchData,
    now: Date = new Date(),
  ): Promise<UserOnboardingRecord> {
    const base: UserOnboardingRecord = this.record ?? {
      userId: id,
      primaryGoals: [],
      welcomeCompletedAt: null,
      tourCompletedAt: null,
      checklistDismissedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.record = {
      ...base,
      ...(patch.primaryGoals !== undefined ? { primaryGoals: [...patch.primaryGoals] } : {}),
      ...(patch.welcomeCompletedAt !== undefined
        ? { welcomeCompletedAt: patch.welcomeCompletedAt }
        : {}),
      ...(patch.tourCompletedAt !== undefined ? { tourCompletedAt: patch.tourCompletedAt } : {}),
      ...(patch.checklistDismissedAt !== undefined
        ? { checklistDismissedAt: patch.checklistDismissedAt }
        : {}),
      ...(patch.completedAt !== undefined ? { completedAt: patch.completedAt } : {}),
      updatedAt: now,
    };
    return { ...this.record };
  }

  async getUserProgressCounts(): Promise<OnboardingProgressCounts> {
    return { ...this.counts };
  }
}

test("UserOnboardingService exibe welcome e checklist 1/5 para usuário novo", async () => {
  const repo = new MemoryOnboardingRepo();
  const service = new UserOnboardingService(repo, noopLogger);

  const state = await service.getMyOnboarding(userId, new Date("2026-12-25T15:00:00.000Z"));
  assert.equal(state.isVeteranUser, false);
  assert.equal(state.shouldShowWelcome, true);
  assert.equal(state.shouldShowChecklist, true);
  assert.equal(state.completedCount, 1);
  assert.equal(state.totalCount, 5);
  assert.equal(state.progressPercent, 20);
  const firstAccountStep = state.steps.find((s) => s.key === OnboardingStepKey.FIRST_FINANCIAL_ACCOUNT);
  assert.equal(firstAccountStep?.completed, false);
});

test("UserOnboardingService protege usuários antigos sem registro prévio e permite restoreChecklist sem reabrir welcome", async () => {
  const repo = new MemoryOnboardingRepo();
  repo.counts.accountsCount = 1;
  const service = new UserOnboardingService(repo, noopLogger);

  const initial = await service.getMyOnboarding(userId, new Date("2026-12-25T15:00:00.000Z"));
  assert.equal(initial.isVeteranUser, true);
  assert.equal(initial.shouldShowWelcome, false);
  assert.equal(initial.shouldShowChecklist, false);

  const restored = await service.updateMyOnboarding(
    userId,
    { restoreChecklist: true },
    new Date("2026-12-25T15:05:00.000Z"),
  );
  assert.equal(restored.isVeteranUser, false);
  assert.equal(restored.shouldShowWelcome, false);
  assert.equal(restored.shouldShowChecklist, true);
});

test("UserOnboardingService protege usuários antigos ao acionar resetTour sem reabrir welcome nem checklist", async () => {
  const repo = new MemoryOnboardingRepo();
  repo.counts.accountsCount = 1;
  const service = new UserOnboardingService(repo, noopLogger);

  const afterReset = await service.updateMyOnboarding(
    userId,
    { resetTour: true },
    new Date("2026-12-25T15:10:00.000Z"),
  );
  assert.equal(afterReset.isVeteranUser, false);
  assert.equal(afterReset.shouldShowWelcome, false);
  assert.equal(afterReset.shouldShowChecklist, false);
  assert.equal(afterReset.tourCompletedAt, null);
});

test("UserOnboardingService atualiza flags e preenche completedAt automaticamente em 5/5", async () => {
  const repo = new MemoryOnboardingRepo();
  const service = new UserOnboardingService(repo, noopLogger);
  const t1 = new Date("2026-12-25T15:00:00.000Z");

  const updated = await service.updateMyOnboarding(
    userId,
    {
      primaryGoals: [OnboardingGoal.SAVE_FOR_GOAL, OnboardingGoal.TRACK_FIXED_BILLS],
      markWelcomeCompleted: true,
      markTourCompleted: true,
    },
    t1,
  );
  assert.equal(updated.shouldShowWelcome, false);
  assert.equal(updated.shouldShowChecklist, true);
  assert.equal(updated.steps[3]?.key, OnboardingStepKey.FIRST_GOAL);
  assert.equal(updated.steps[4]?.key, OnboardingStepKey.FIRST_RECURRING);
  assert.equal(updated.completedAt, null);

  // Completa os 5 passos reais
  repo.counts = {
    accountsCount: 1,
    transactionsCount: 1,
    recurringCount: 1,
    budgetsCount: 0,
    goalsCount: 1,
    groupsOrFriendsCount: 0,
  };

  const t2 = new Date("2026-12-25T16:00:00.000Z");
  const completed = await service.getMyOnboarding(userId, t2);
  assert.equal(completed.completedCount, 5);
  assert.equal(completed.progressPercent, 100);
  assert.equal(completed.completedAt, t2.toISOString());

  // Dispensa checklist e reseta tour
  const dismissed = await service.updateMyOnboarding(
    userId,
    { dismissChecklist: true, resetTour: true },
    new Date("2026-12-25T16:05:00.000Z"),
  );
  assert.equal(dismissed.shouldShowChecklist, false);
  assert.equal(dismissed.tourCompletedAt, null);
});

test("PrismaUserOnboardingRepository consulta progresso com findFirst leve em paralelo filtrando contas ativas", async () => {
  const findFirstCalls: string[] = [];
  let accountWhere: Record<string, unknown> | undefined;
  const prismaMock = {
    userOnboarding: {
      findUnique: async () => null,
      upsert: async (args: { create: Record<string, unknown> }) => args.create,
    },
    account: {
      findFirst: async (args: { where?: Record<string, unknown> }) => {
        accountWhere = args?.where;
        findFirstCalls.push("account");
        return { id: "a1" };
      },
    },
    transaction: {
      findFirst: async () => {
        findFirstCalls.push("transaction");
        return null;
      },
    },
    recurringTransaction: {
      findFirst: async () => {
        findFirstCalls.push("recurringTransaction");
        return { id: "r1" };
      },
    },
    budget: {
      findFirst: async () => {
        findFirstCalls.push("budget");
        return null;
      },
    },
    goal: {
      findFirst: async () => {
        findFirstCalls.push("goal");
        return null;
      },
    },
    groupMember: {
      findFirst: async () => {
        findFirstCalls.push("groupMember");
        return null;
      },
    },
    friendship: {
      findFirst: async () => {
        findFirstCalls.push("friendship");
        return { id: "f1" };
      },
    },
  } as unknown as PrismaUserOnboardingClient;

  const repo = new PrismaUserOnboardingRepository(prismaMock);
  const counts = await repo.getUserProgressCounts(userId);
  assert.equal(findFirstCalls.length, 7);
  assert.equal(accountWhere?.status, "ACTIVE");
  assert.deepEqual(counts, {
    accountsCount: 1,
    transactionsCount: 0,
    recurringCount: 1,
    budgetsCount: 0,
    goalsCount: 0,
    groupsOrFriendsCount: 1,
  });
});
