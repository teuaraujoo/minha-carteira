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
  UserOnboardingService,
  type IUserOnboardingRepository,
  type OnboardingProgressCounts,
  type UserOnboardingPatchData,
  type UserOnboardingRecord,
} from "../../src/modules/users/index.js";
import { createUsersRouter } from "../../src/modules/users/presentation/routes/users.routes.js";
import { OnboardingGoal, OnboardingStepKey, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

const origin = "https://carteira.example";
const ownerId = "11111111-1111-4111-8111-111111111111";
const sessionId = "22222222-2222-4222-8222-222222222222";

class HttpMemoryOnboardingRepository implements IUserOnboardingRepository {
  record: UserOnboardingRecord | null = null;
  counts: OnboardingProgressCounts = {
    accountsCount: 0,
    transactionsCount: 0,
    recurringCount: 0,
    budgetsCount: 0,
    goalsCount: 0,
    groupsOrFriendsCount: 0,
  };

  async findByUserId(userId: string): Promise<UserOnboardingRecord | null> {
    return this.record?.userId === userId ? { ...this.record } : null;
  }

  async upsertPatch(
    userId: string,
    patch: UserOnboardingPatchData,
    now: Date = new Date(),
  ): Promise<UserOnboardingRecord> {
    const base: UserOnboardingRecord = this.record ?? {
      userId,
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

test("rotas GET e PATCH /api/v1/users/me/onboarding validam auth, CSRF e Zod .strict()", async () => {
  const repo = new HttpMemoryOnboardingRepository();
  const onboardingService = new UserOnboardingService(repo, noopLogger);
  const jwtProvider = new JsonWebTokenProvider("segredo-onboarding-http-teste", "minha-carteira-api");
  const refreshRepo: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (sid) => (sid === sessionId ? { id: sessionId, userId: ownerId } as never : null),
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };
  const userService = {
    findActiveUserById: async (id: string) => ({
      id,
      role: "USER",
      capabilities: [],
      status: UserStatus.ACTIVE,
    }),
  } as unknown as UserService;

  const usersRouter = createUsersRouter(
    userService,
    jwtProvider,
    refreshRepo,
    [origin],
    onboardingService,
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter,
    allowedOrigins: [origin],
  });

  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/api/v1/users/me/onboarding`;

    const unauthGet = await fetch(url);
    assert.equal(unauthGet.status, 401);

    const token = await jwtProvider.signAccessToken({ userId: ownerId, sessionId });
    const csrf = createCsrfToken();
    const cookie = `${AUTH_COOKIE_NAMES.access}=${token}; ${AUTH_COOKIE_NAMES.csrf}=${csrf}`;

    const okGet = await fetch(url, { headers: { Cookie: cookie } });
    assert.equal(okGet.status, 200);
    const getBody = (await okGet.json()) as {
      data: { shouldShowWelcome: boolean; shouldShowChecklist: boolean; steps: unknown[] };
    };
    assert.equal(getBody.data.shouldShowWelcome, true);
    assert.equal(getBody.data.shouldShowChecklist, true);
    assert.equal(getBody.data.steps.length, 5);

    const noCsrfPatch = await fetch(url, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ markWelcomeCompleted: true }),
    });
    assert.equal(noCsrfPatch.status, 403);

    const emptyPatch = await fetch(url, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: cookie, "x-csrf-token": csrf, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);

    const strictExtraFieldPatch = await fetch(url, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: cookie, "x-csrf-token": csrf, "Content-Type": "application/json" },
      body: JSON.stringify({ markWelcomeCompleted: true, unexpectedField: true }),
    });
    assert.equal(strictExtraFieldPatch.status, 400);

    const okPatch = await fetch(url, {
      method: "PATCH",
      headers: { Origin: origin, Cookie: cookie, "x-csrf-token": csrf, "Content-Type": "application/json" },
      body: JSON.stringify({
        primaryGoals: [OnboardingGoal.TRACK_FIXED_BILLS],
        markWelcomeCompleted: true,
      }),
    });
    assert.equal(okPatch.status, 200);
    const patchBody = (await okPatch.json()) as {
      data: {
        shouldShowWelcome: boolean;
        primaryGoals: string[];
        steps: Array<{ key: string; highlighted: boolean }>;
      };
    };
    assert.equal(patchBody.data.shouldShowWelcome, false);
    assert.deepEqual(patchBody.data.primaryGoals, [OnboardingGoal.TRACK_FIXED_BILLS]);
    assert.equal(patchBody.data.steps[3]?.key, OnboardingStepKey.FIRST_RECURRING);
    assert.equal(patchBody.data.steps[3]?.highlighted, true);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
