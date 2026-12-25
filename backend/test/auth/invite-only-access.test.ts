import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { Router } from "express";
import { createApp } from "../../src/app/app.js";
import type { EmailProvider } from "../../src/shared/application/contracts/email-provider.contract.js";
import type { AccessInviteEmail } from "../../src/shared/application/interfaces/auth-emails.interfaces.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";
import type { JwtProvider, TokenHasher, VerifiedToken } from "../../src/modules/auth/application/contracts/auth.contracts.js";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import { ACCESS_INVITE_TTL_MS } from "../../src/modules/auth/domain/constants/auth.constants.js";
import { Challenge } from "../../src/modules/auth/domain/entities/challenge.entity.js";
import { AccessInviteStatus, ChallengePurpose, ChallengeStatus, ChallengeSubjectType } from "../../src/modules/auth/domain/enums/auth.enums.js";
import type {
  AccessInviteRecord,
  IAccessInviteRepository,
} from "../../src/modules/auth/domain/interfaces/access-invite-repository.interface.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import {
  PrismaAccessInviteRepository,
  type PrismaAccessInviteClient,
} from "../../src/modules/auth/infrastructure/repositories/access-invite.repository.js";
import { InMemoryPasswordResetRateLimiter } from "../../src/modules/auth/infrastructure/security/in-memory-password-reset-rate-limiter.js";
import { createAuthRouter } from "../../src/modules/auth/presentation/routes/auth.routes.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

const origin = "https://carteira.example";
const adminId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const sessionId = "33333333-3333-4333-8333-333333333333";

function createInMemoryInviteHarness(options: {
  inviteOnlyEnabled?: boolean;
  failEmail?: boolean;
} = {}) {
  let inviteOnlyEnabled = options.inviteOnlyEnabled ?? true;
  let failEmail = options.failEmail ?? false;
  const invites: AccessInviteRecord[] = [];
  const sentInvites: AccessInviteEmail[] = [];
  const registeredUsers = new Map<string, {
    id: string;
    email: string;
    role: UserRoles;
    status: UserStatus;
    inactivatedAt: Date | null;
  }>([
    [
      "admin@example.com",
      { id: adminId, email: "admin@example.com", role: UserRoles.ADMIN, status: UserStatus.ACTIVE, inactivatedAt: null },
    ],
    [
      "existente@example.com",
      { id: userId, email: "existente@example.com", role: UserRoles.USER, status: UserStatus.ACTIVE, inactivatedAt: null },
    ],
  ]);

  const accessInviteRepository: IAccessInviteRepository = {
    isInviteOnlyEnabled: async () => inviteOnlyEnabled,
    findLatestPendingByEmail: async (email) => {
      const normalized = email.trim().toLowerCase();
      const matching = invites
        .filter((i) => i.email === normalized && i.status === AccessInviteStatus.PENDING)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return matching[0] ?? null;
    },
    replacePendingInvite: async (input) => {
      for (const existing of invites) {
        if (existing.email === input.email && existing.status === AccessInviteStatus.PENDING) {
          existing.status = AccessInviteStatus.REVOKED;
          existing.revokedAt = input.now;
          existing.updatedAt = input.now;
        }
      }
      const created: AccessInviteRecord = {
        id: input.id,
        email: input.email,
        status: AccessInviteStatus.PENDING,
        invitedByUserId: input.invitedByUserId,
        usedByUserId: null,
        expiresAt: input.expiresAt,
        usedAt: null,
        revokedAt: null,
        createdAt: input.now,
        updatedAt: input.now,
      };
      invites.push(created);
      return created;
    },
    markRevoked: async (inviteId, revokedAt) => {
      const found = invites.find((i) => i.id === inviteId && i.status === AccessInviteStatus.PENDING);
      if (found) {
        found.status = AccessInviteStatus.REVOKED;
        found.revokedAt = revokedAt;
        found.updatedAt = revokedAt;
      }
    },
    markUsedByEmail: async (email, usedByUserId, usedAt) => {
      const normalized = email.trim().toLowerCase();
      let count = 0;
      for (const inv of invites) {
        if (inv.email === normalized && inv.status === AccessInviteStatus.PENDING) {
          inv.status = AccessInviteStatus.USED;
          inv.usedByUserId = usedByUserId;
          inv.usedAt = usedAt;
          inv.updatedAt = usedAt;
          count += 1;
        }
      }
      return count;
    },
  };

  let storedChallenge: Challenge | null = null;
  const challengeRepository: IChallengeRepository = {
    save: async (challenge) => {
      storedChallenge = challenge;
    },
    findById: async (id) => (storedChallenge?.id === id ? storedChallenge : null),
    findLatestByPurposeAndEmail: async () => null,
    countByPurposeAndEmailSince: async () => 0,
    invalidateOpenByPurposeAndEmail: async () => 0,
    registerInvalidAttempt: async () => false,
    completeIfUsable: async () => false,
    registerInvalidAttemptForPurpose: async () => false,
    completeIfUsableForPurpose: async (id, _purpose, _subjectType, _maxAttempts, _meta, at) => {
      if (!storedChallenge || storedChallenge.id !== id) return false;
      storedChallenge = new Challenge({
        ...storedChallenge,
        id: storedChallenge.id,
        purpose: storedChallenge.purpose,
        subjectType: storedChallenge.subjectType,
        subjectId: storedChallenge.subjectId,
        targetEmail: storedChallenge.targetEmail,
        secretHash: storedChallenge.secretHash,
        status: ChallengeStatus.COMPLETED,
        attempts: storedChallenge.attempts,
        maxAttempts: storedChallenge.maxAttempts,
        metadata: storedChallenge.metadata,
        expiresAt: storedChallenge.expiresAt,
        consumedAt: at,
        createdAt: storedChallenge.createdAt,
        updatedAt: at,
      });
      return true;
    },
    markFailed: async () => undefined,
  };

  const prismaMock = {
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>) =>
      cb({
        $executeRaw: async () => 1,
        challenge: {
          updateMany: async () => ({ count: 0 }),
          create: async (args: { data: Record<string, unknown> }) => args.data,
          findFirst: async () => null,
          count: async () => 0,
        },
      }),
  } as unknown as PrismaClient;

  const userService = {
    findAuthStatusByEmail: async (email: string) => {
      const user = registeredUsers.get(email.trim().toLowerCase());
      if (!user) return null;
      return { id: user.id, status: user.status, inactivatedAt: user.inactivatedAt };
    },
    findActiveUserById: async (id: string) => {
      for (const user of registeredUsers.values()) {
        if (user.id === id) {
          return { id: user.id, role: user.role, capabilities: [], status: user.status };
        }
      }
      return null;
    },
    registerUser: async (input: { email: string; name: string; username: string }) => {
      const email = input.email.trim().toLowerCase();
      const createdId = "44444444-4444-4444-8444-444444444444";
      registeredUsers.set(email, {
        id: createdId,
        email,
        role: UserRoles.USER,
        status: UserStatus.ACTIVE,
        inactivatedAt: null,
      });
      return {
        id: createdId,
        username: input.username,
        name: input.name,
        email,
        phone: "+5585999999999",
        role: UserRoles.USER,
        capabilities: [],
        status: UserStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        inactivatedAt: null,
      };
    },
  } as unknown as UserService;

  const tokenHasher: TokenHasher = {
    hash: async (value) => `hash:${value}`,
    matches: async (raw, hash) => hash === `hash:${raw}`,
  };

  const jwtProvider: JwtProvider = {
    signAccessToken: async ({ userId: sub, sessionId: sid }) => `access:${sub}:${sid}`,
    signRefreshToken: async ({ userId: sub, sessionId: sid }) => `refresh:${sub}:${sid}`,
    signOnboardingToken: async ({ email, challengeId }) => `onboarding:${email}:${challengeId}`,
    verifyAccessToken: async (token) => {
      const [, sub, sid] = token.split(":");
      return {
        userId: sub ?? "",
        sessionId: sid ?? "",
        tokenId: "jti-access",
        issuer: "minha-carteira-api",
        type: "access",
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      } satisfies VerifiedToken;
    },
    verifyRefreshToken: async () => {
      throw new Error("not used");
    },
    verifyOnboardingToken: async (token) => {
      const [, email, challengeId] = token.split(":");
      return {
        email: email ?? "",
        challengeId: challengeId ?? "",
        tokenId: "jti-onboarding",
        issuer: "minha-carteira-api",
        type: "onboarding",
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      };
    },
  };

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (sid) =>
      sid === sessionId
        ? ({ id: sessionId, userId: adminId } as never)
        : sid === "user-session"
          ? ({ id: "user-session", userId } as never)
          : null,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };

  const emailProvider: EmailProvider = {
    sendPasswordReset: async () => undefined,
    sendPasswordChanged: async () => undefined,
    sendAccountReactivation: async () => undefined,
    sendMfaCode: async () => undefined,
    sendFriendRequest: async () => undefined,
    sendAccountDeleted: async () => undefined,
    sendAccessInvite: async (input) => {
      if (failEmail) {
        throw new AppError({
          status: 502,
          code: ErrorCode.INTERNAL_ERROR,
          message: "Não foi possível enviar o e-mail de autenticação.",
        });
      }
      sentInvites.push(input);
    },
  };

  const authService = new AuthService(
    refreshTokenRepository,
    tokenHasher,
    { hash: async (v) => v, compare: async () => true },
    userService,
    jwtProvider,
    prismaMock,
    challengeRepository,
    {
      emailProvider,
      tokenGenerator: { generate: () => "secret-token" },
      rateLimiter: new InMemoryPasswordResetRateLimiter(),
      frontendUrl: "https://carteira.example",
      logger: noopLogger,
    },
    undefined,
    accessInviteRepository,
  );

  return {
    authService,
    tokenHasher,
    jwtProvider,
    userService,
    refreshTokenRepository,
    invites,
    sentInvites,
    setInviteOnlyEnabled: (enabled: boolean) => {
      inviteOnlyEnabled = enabled;
    },
    setFailEmail: (failing: boolean) => {
      failEmail = failing;
    },
    setStoredChallenge: (challenge: Challenge) => {
      storedChallenge = challenge;
    },
  };
}

const metadata = { location: null, userAgent: "Test", ipAddress: "127.0.0.1", deviceId: null };

test("invite_only_enabled = false permite identify, requestMfa e register normalmente e consome convite pendente se existir", async () => {
  const harness = createInMemoryInviteHarness({ inviteOnlyEnabled: false });

  await harness.authService.sendAccessInvite({
    actorUserId: adminId,
    email: "Convidado@example.com",
  });
  assert.equal(harness.invites.length, 1);

  const identify = await harness.authService.identifyEmail({ email: "livre@example.com", metadata });
  assert.equal(identify.isRegistered, false);

  const registered = await harness.authService.registerWithInviteGuard({
    name: "Convidado Teste",
    username: "convidado.teste",
    email: "convidado@example.com",
    phone: "+5585999999999",
    password: "SenhaForte@123",
  });
  assert.equal(registered.email, "convidado@example.com");
  assert.equal(harness.invites[0]?.status, AccessInviteStatus.USED);
  assert.equal(harness.invites[0]?.usedByUserId, registered.id);
});

test("invite_only_enabled = true preserva usuários existentes e bloqueia não convidados/expirados em identify, requestMfa, validateMfa e register", async () => {
  const harness = createInMemoryInviteHarness({ inviteOnlyEnabled: true });

  // Usuário já cadastrado não é bloqueado
  const existing = await harness.authService.identifyEmail({ email: "existente@example.com", metadata });
  assert.deepEqual(existing, { isRegistered: true });

  // Novo e-mail sem convite -> 403 INVITE_ONLY nos 4 fluxos
  for (const fn of [
    () => harness.authService.identifyEmail({ email: "sem.convite@example.com", metadata }),
    () => harness.authService.requestMfa({ email: "sem.convite@example.com", metadata }),
    () =>
      harness.authService.registerWithInviteGuard({
        name: "Sem Convite",
        username: "sem.convite",
        email: "sem.convite@example.com",
        phone: "+5585988887777",
        password: "SenhaForte@123",
      }),
  ]) {
    await assert.rejects(
      fn,
      (err: unknown) =>
        err instanceof AppError &&
        err.status === 403 &&
        (err.details as { reason?: string } | undefined)?.reason === "INVITE_ONLY",
    );
  }

  // validateMfa (ramo onboarding) também bloqueia se convite for revogado/expirado antes de validar código
  const challengeId = "55555555-5555-4555-8555-555555555555";
  harness.setStoredChallenge(
    new Challenge({
      id: challengeId,
      purpose: ChallengePurpose.EMAIL_VERIFICATION,
      subjectType: ChallengeSubjectType.EMAIL,
      subjectId: null,
      targetEmail: "sem.convite@example.com",
      secretHash: `hash:${challengeId}:123456`,
      status: ChallengeStatus.REQUESTED,
      attempts: 0,
      maxAttempts: 3,
      metadata: { issued: metadata, consumed: null },
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
  await assert.rejects(
    () => harness.authService.validateMfa({ challengeId, code: "123456", metadata }),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 403 &&
      (err.details as { reason?: string } | undefined)?.reason === "INVITE_ONLY",
  );

  // Convite expirado (>24h) -> 403 INVITE_EXPIRED
  harness.invites.push({
    id: "inv-exp",
    email: "expirado@example.com",
    status: AccessInviteStatus.PENDING,
    invitedByUserId: adminId,
    usedByUserId: null,
    expiresAt: new Date(Date.now() - 60_000),
    usedAt: null,
    revokedAt: null,
    createdAt: new Date(Date.now() - ACCESS_INVITE_TTL_MS - 60_000),
    updatedAt: new Date(Date.now() - ACCESS_INVITE_TTL_MS - 60_000),
  });
  await assert.rejects(
    () => harness.authService.identifyEmail({ email: "expirado@example.com", metadata }),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 403 &&
      (err.details as { reason?: string } | undefined)?.reason === "INVITE_EXPIRED",
  );
});

test("POST /api/v1/auth/invites restringe a ADMIN, rejeita duplicados (409), revoga ao reenviar/falhar, e rotas auth expõem 403 estruturado mesmo em NODE_ENV=production", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const harness = createInMemoryInviteHarness({ inviteOnlyEnabled: true });

  const router = createAuthRouter(
    harness.authService,
    harness.tokenHasher,
    harness.jwtProvider,
    harness.userService,
    harness.refreshTokenRepository,
    [origin],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: router,
    usersRouter: Router(),
    allowedOrigins: [origin],
  });
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1/auth`;
    const csrfToken = createCsrfToken();

    const adminAccessToken = await harness.jwtProvider.signAccessToken({
      userId: adminId,
      sessionId,
    });
    const adminCookie = `${AUTH_COOKIE_NAMES.access}=${adminAccessToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;

    const userAccessToken = await harness.jwtProvider.signAccessToken({
      userId,
      sessionId: "user-session",
    });
    const userCookie = `${AUTH_COOKIE_NAMES.access}=${userAccessToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;

    // Sem auth -> 401
    const unauthRes = await fetch(`${baseUrl}/invites`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "vip@example.com" }),
    });
    assert.equal(unauthRes.status, 401);

    // Usuário comum -> 403
    const nonAdminRes = await fetch(`${baseUrl}/invites`, {
      method: "POST",
      headers: { Origin: origin, Cookie: userCookie, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "vip@example.com" }),
    });
    assert.equal(nonAdminRes.status, 403);

    // E-mail já cadastrado -> 409
    const dupUserRes = await fetch(`${baseUrl}/invites`, {
      method: "POST",
      headers: { Origin: origin, Cookie: adminCookie, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "existente@example.com" }),
    });
    assert.equal(dupUserRes.status, 409);

    // Envio por ADMIN -> 201 + link /login?email=... + 24h
    const inviteRes = await fetch(`${baseUrl}/invites`, {
      method: "POST",
      headers: { Origin: origin, Cookie: adminCookie, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "VIP@example.com" }),
    });
    assert.equal(inviteRes.status, 201);
    const inviteBody = (await inviteRes.json()) as { data: { id: string; email: string; status: string } };
    assert.equal(inviteBody.data.email, "vip@example.com");
    assert.equal(inviteBody.data.status, AccessInviteStatus.PENDING);
    assert.equal(harness.sentInvites[0]?.loginUrl, "https://carteira.example/login?email=vip%40example.com");
    assert.equal(harness.sentInvites[0]?.expiresInHours, 24);

    // Reenvio revoga convite anterior e cria novo pendente
    const reinviteRes = await fetch(`${baseUrl}/invites`, {
      method: "POST",
      headers: { Origin: origin, Cookie: adminCookie, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "vip@example.com" }),
    });
    assert.equal(reinviteRes.status, 201);
    assert.equal(harness.invites[0]?.status, AccessInviteStatus.REVOKED);
    assert.equal(harness.invites[1]?.status, AccessInviteStatus.PENDING);

    // Falha no Resend -> revoga novo convite e retorna 502
    harness.setFailEmail(true);
    const failSendRes = await fetch(`${baseUrl}/invites`, {
      method: "POST",
      headers: { Origin: origin, Cookie: adminCookie, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "falha@example.com" }),
    });
    assert.equal(failSendRes.status, 502);
    const failedInvite = harness.invites.find((i) => i.email === "falha@example.com");
    assert.equal(failedInvite?.status, AccessInviteStatus.REVOKED);

    // identify bloqueado em NODE_ENV=production expõe details.reason = INVITE_ONLY
    const blockedIdentifyRes = await fetch(`${baseUrl}/identify`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "intruso@example.com" }),
    });
    assert.equal(blockedIdentifyRes.status, 403);
    const blockedIdentifyBody = (await blockedIdentifyRes.json()) as {
      status: number;
      code: string;
      details?: { reason?: string };
    };
    assert.equal(blockedIdentifyBody.details?.reason, "INVITE_ONLY");

    // register bloqueado em NODE_ENV=production expõe details.reason = INVITE_ONLY
    const blockedRegisterRes = await fetch(`${baseUrl}/register`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "intruso_user",
        name: "Intruso Teste",
        email: "intruso@example.com",
        phone: "+5585999999999",
        password: "senha segura",
      }),
    });
    assert.equal(blockedRegisterRes.status, 403);
    const blockedRegisterBody = (await blockedRegisterRes.json()) as { details?: { reason?: string } };
    assert.equal(blockedRegisterBody.details?.reason, "INVITE_ONLY");

    // Usuário convidado consegue identificar, cadastrar e consome o convite
    const allowedIdentifyRes = await fetch(`${baseUrl}/identify`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "vip@example.com" }),
    });
    assert.equal(allowedIdentifyRes.status, 200);

    const allowedRegisterRes = await fetch(`${baseUrl}/register`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`, "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "vip_user",
        name: "Usuario Convidado",
        email: "vip@example.com",
        phone: "+5585999999999",
        password: "senha segura",
      }),
    });
    assert.equal(allowedRegisterRes.status, 201);
    assert.equal(harness.invites[1]?.status, AccessInviteStatus.USED);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test("PrismaAccessInviteRepository consulta system_settings e gerencia convites em transação", async () => {
  let settingValue: string | null = "true";
  const txUpdates: unknown[] = [];
  let createdData: Record<string, unknown> | undefined;

  const prismaMock = {
    systemSetting: {
      findUnique: async () => (settingValue === null ? null : { value: settingValue }),
    },
    accessInvite: {
      findFirst: async () => null,
      updateMany: async (args: unknown) => {
        txUpdates.push(args);
        return { count: 1 };
      },
      create: async () => {
        throw new Error("should use transaction");
      },
    },
    $transaction: async <T>(
      fn: (tx: {
        accessInvite: {
          findFirst: () => Promise<null>;
          updateMany: (args: unknown) => Promise<{ count: number }>;
          create: (args: { data: Record<string, unknown> }) => Promise<Record<string, unknown>>;
        };
      }) => Promise<T>,
    ) =>
      fn({
        accessInvite: {
          findFirst: async () => null,
          updateMany: async (args) => {
            txUpdates.push(args);
            return { count: 1 };
          },
          create: async (args) => {
            createdData = args.data;
            return args.data;
          },
        },
      }),
  } as unknown as PrismaAccessInviteClient;

  const repo = new PrismaAccessInviteRepository(prismaMock);
  assert.equal(await repo.isInviteOnlyEnabled(), true);
  settingValue = "FALSE";
  assert.equal(await repo.isInviteOnlyEnabled(), false);

  const now = new Date("2026-12-25T12:00:00.000Z");
  const expiresAt = new Date(now.getTime() + ACCESS_INVITE_TTL_MS);
  const replaced = await repo.replacePendingInvite({
    id: "inv-1",
    email: "Convidado@Example.com",
    invitedByUserId: adminId,
    expiresAt,
    now,
  });

  assert.equal(replaced.email, "convidado@example.com");
  assert.equal(replaced.status, AccessInviteStatus.PENDING);
  assert.equal(createdData?.email, "convidado@example.com");
  assert.equal(txUpdates.length, 1);

  assert.equal(await repo.markUsedByEmail("Convidado@Example.com", userId, now), 1);
  await repo.markRevoked("inv-1", now);
  assert.equal(txUpdates.length, 3);
});
