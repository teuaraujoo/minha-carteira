import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router, type Express } from "express";
import type { Resend } from "resend";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { createApp } from "../../src/app/app.js";
import type {
  JwtProvider,
  PasswordResetRateLimiter,
  TokenGenerator,
} from "../../src/modules/auth/application/contracts/auth.contracts.js";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import { Challenge } from "../../src/modules/auth/domain/entities/challenge.entity.js";
import {
  ChallengePurpose,
  ChallengeStatus,
  ChallengeSubjectType,
} from "../../src/modules/auth/domain/enums/auth.enums.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { Sha256TokenHasher } from "../../src/modules/auth/infrastructure/security/sha256-token.hasher.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { createAuthRouter } from "../../src/modules/auth/presentation/routes/auth.routes.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import { NotificationsService } from "../../src/modules/notifications/application/services/notifications.service.js";
import {
  NotificationCategory,
  NotificationType,
} from "../../src/modules/notifications/domain/enums/notification.enums.js";
import type { INotificationRepository } from "../../src/modules/notifications/domain/interfaces/notification-repository.interface.js";
import { InProcessBoundedDispatcher } from "../../src/modules/recurring-transactions/application/services/in-process-bounded.dispatcher.js";
import { ProcessDueRecurringTransactionsService } from "../../src/modules/recurring-transactions/application/services/process-due-recurring-transactions.service.js";
import {
  RecurringFrequency,
  RecurringTransactionStatus,
  TransactionType,
} from "../../src/modules/recurring-transactions/domain/enums/recurring-transaction.enums.js";
import type {
  IRecurringProcessingRepository,
  ProcessRuleNowResult,
  ProcessSingleRuleResult,
} from "../../src/modules/recurring-transactions/domain/interfaces/recurring-processing.interfaces.js";
import {
  PrismaRecurringProcessingRepository,
  type PrismaRecurringProcessingClient,
} from "../../src/modules/recurring-transactions/infrastructure/repositories/prisma-recurring-processing.repository.js";
import type { StorageOperations } from "../../src/modules/storage/domain/interfaces/storage.interfaces.js";
import { PurgeInactiveAccountsService } from "../../src/modules/users/application/services/purge-inactive-accounts.service.js";
import { UserService } from "../../src/modules/users/application/services/users.service.js";
import { User } from "../../src/modules/users/domain/entities/users.entity.js";
import {
  UserDeactivationSource,
  UserRoles,
  UserStatus,
} from "../../src/modules/users/domain/enums/users.enums.js";
import type { IInactiveAccountPurgeRepository } from "../../src/modules/users/domain/interfaces/inactive-account-purge.repository.interface.js";
import { PrismaInactiveAccountPurgeRepository } from "../../src/modules/users/infrastructure/repositories/prisma-inactive-account-purge.repository.js";
import type { EmailProvider } from "../../src/shared/application/contracts/email-provider.contract.js";
import { noopLogger, type AppLogger } from "../../src/shared/application/logging/app-logger.js";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
  sanitizeOperationalErrorMessage,
  sanitizeOperationalMetadata,
  type IOperationalFailureRecorder,
  type RecordOperationalFailureInput,
} from "../../src/shared/application/observability/operational-failure-recorder.js";
import type { PasswordHasher } from "../../src/shared/application/security/password-hasher.js";
import {
  PrismaOperationalFailureRecorder,
  type PrismaOperationalFailureClient,
} from "../../src/shared/infrastructure/observability/prisma-operational-failure.recorder.js";
import { ResendEmailProvider } from "../../src/shared/infrastructure/providers/email/resend-email.provider.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";
import { createUsersRepositoryDouble } from "../users/users-repository.double.js";

const ORIGIN = "https://carteira.example";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const RULE_ID = "22222222-2222-4222-8222-222222222222";

async function withServer(app: Express, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server: Server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  try {
    const { port } = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("UserService.deactivateMyAccount grava deactivatedByType=SELF, deactivatedByUserId e deactivationReason=null", async () => {
  const capturedUpdates: Array<Record<string, unknown>> = [];
  const transaction = {
    $queryRaw: async () => [{ status: "ACTIVE" }],
    user: {
      updateMany: async (input: { data: Record<string, unknown> }) => {
        capturedUpdates.push(input.data);
        return { count: 1 };
      },
    },
    refreshToken: {
      updateMany: async () => ({ count: 1 }),
    },
  } as unknown as Prisma.TransactionClient;

  const prisma = {
    $transaction: async <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => fn(transaction),
  } as unknown as PrismaClient;

  const userService = new UserService(
    createUsersRepositoryDouble(),
    {} as StorageOperations,
    noopLogger,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    prisma,
  );

  await userService.deactivateMyAccount(USER_ID);
  assert.equal(capturedUpdates.length, 1);
  assert.equal(capturedUpdates[0]?.status, "INACTIVE");
  assert.equal(capturedUpdates[0]?.deactivatedByType, "SELF");
  assert.equal(capturedUpdates[0]?.deactivatedByUserId, USER_ID);
  assert.equal(capturedUpdates[0]?.deactivationReason, null);
});

test("AuthService bloqueia conta suspensa por ADMIN em identify, requestAccountReactivation e confirmAccountReactivation (inclusive em production)", async (t) => {
  const previousNodeEnv = process.env.NODE_ENV;
  t.after(() => {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });
  process.env.NODE_ENV = "production";

  const inactivatedAt = new Date("2026-12-20T12:00:00.000Z");
  const adminSuspendedUser = new User({
    id: USER_ID,
    username: "suspenso",
    name: "Usuário Suspenso",
    email: "suspenso@example.com",
    phone: "+5585999999999",
    role: UserRoles.USER,
    passwordHash: "hash",
    capabilities: [],
    status: UserStatus.INACTIVE,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: inactivatedAt,
    inactivatedAt,
    deactivatedByType: UserDeactivationSource.ADMIN,
    deactivatedByUserId: "99999999-9999-4999-8999-999999999999",
    deactivationReason: "Atividade suspeita",
  });

  let savedChallenges = 0;
  let completedChallenges = 0;
  let reactivateCalled = 0;
  let sentEmails = 0;

  const userService = new UserService(
    createUsersRepositoryDouble({
      findByEmail: async (email) => (email === "suspenso@example.com" ? adminSuspendedUser : null),
      findById: async (id) => (id === USER_ID ? adminSuspendedUser : null),
    }),
    {} as StorageOperations,
    noopLogger,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    {} as PrismaClient,
  );
  // Espia chamadas indevidas de reativação
  const origReactivate = userService.reactivateUserById.bind(userService);
  userService.reactivateUserById = async (id: string) => {
    reactivateCalled += 1;
    return origReactivate(id);
  };

  const tokenHasher = new Sha256TokenHasher();
  const secretHash = await tokenHasher.hash("valid-secret");
  const usableChallenge = new Challenge({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    purpose: ChallengePurpose.ACCOUNT_REACTIVATION,
    subjectType: ChallengeSubjectType.USER,
    subjectId: USER_ID,
    secretHash,
    status: ChallengeStatus.REQUESTED,
    attempts: 0,
    maxAttempts: 3,
    metadata: {
      issued: { location: null, deviceId: null, userAgent: null, ipAddress: null },
      consumed: null,
    },
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const challengeRepo: IChallengeRepository = {
    save: async () => {
      savedChallenges += 1;
    },
    findById: async (id) => (id === usableChallenge.id ? usableChallenge : null),
    findLatestByPurposeAndEmail: async () => null,
    countByPurposeAndEmailSince: async () => 0,
    invalidateOpenByPurposeAndEmail: async () => 0,
    registerInvalidAttempt: async () => false,
    completeIfUsable: async () => false,
    registerInvalidAttemptForPurpose: async () => false,
    markFailed: async () => undefined,
    completeIfUsableForPurpose: async () => {
      completedChallenges += 1;
      return true;
    },
  };

  const jwtProvider: JwtProvider = new JsonWebTokenProvider("segredo-admin-suspension-test", "minha-carteira-api");
  const refreshRepo: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async () => null,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };

  const authService = new AuthService(
    refreshRepo,
    tokenHasher,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    userService,
    jwtProvider,
    {} as PrismaClient,
    challengeRepo,
    {
      emailProvider: {
        sendAccountReactivation: async () => {
          sentEmails += 1;
        },
      } as unknown as EmailProvider,
      tokenGenerator: { generate: () => "secret" } as TokenGenerator,
      rateLimiter: { consume: () => true } as PasswordResetRateLimiter,
      frontendUrl: ORIGIN,
      logger: noopLogger,
    },
  );

  const authRouter = createAuthRouter(
    authService,
    tokenHasher,
    jwtProvider,
    userService,
    refreshRepo,
    [ORIGIN],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter,
    usersRouter: Router(),
    allowedOrigins: [ORIGIN],
  });

  await withServer(app, async (baseUrl) => {
    const csrf = createCsrfToken();

    // 1. POST /identify retorna 403 com ACCOUNT_SUSPENDED_BY_ADMIN mesmo em production
    const identifyRes = await fetch(`${baseUrl}/api/v1/auth/identify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ORIGIN,
        "x-csrf-token": csrf,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrf}`,
      },
      body: JSON.stringify({ email: "suspenso@example.com" }),
    });
    assert.equal(identifyRes.status, 403);
    assert.deepEqual(await identifyRes.json(), {
      status: 403,
      code: "FORBIDDEN",
      message: "Sua conta foi suspensa pela administração. Entre em contato com o suporte.",
      details: {
        reason: "ACCOUNT_SUSPENDED_BY_ADMIN",
        inactivatedAt: "2026-12-20T12:00:00.000Z",
      },
    });

    // 2. POST /account-reactivation mantém 202 neutro mas não cria desafio nem envia e-mail
    const reactivationReq = await fetch(`${baseUrl}/api/v1/auth/account-reactivation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ORIGIN,
        "x-csrf-token": csrf,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrf}`,
      },
      body: JSON.stringify({ email: "suspenso@example.com" }),
    });
    assert.equal(reactivationReq.status, 202);
    assert.equal(savedChallenges, 0);
    assert.equal(sentEmails, 0);
  });

  // 3. confirmAccountReactivation rejeita com 403 sem completar desafio nem reativar usuário
  await assert.rejects(
    authService.confirmAccountReactivation({
      token: `${usableChallenge.id}.valid-secret`,
      metadata: { location: null, deviceId: null, userAgent: null, ipAddress: null },
    }),
    (error: unknown) =>
      error instanceof AppError &&
      error.status === 403 &&
      error.code === ErrorCode.FORBIDDEN &&
      (error.details as { reason?: string } | undefined)?.reason === "ACCOUNT_SUSPENDED_BY_ADMIN",
  );
  assert.equal(completedChallenges, 0);
  assert.equal(reactivateCalled, 0);
});

test("PrismaInactiveAccountPurgeRepository.findInactiveUsersBatch exclui contas com deactivatedByType=ADMIN preservando SELF e null", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  const rows = [
    { id: "self-user", email: "self@example.com", name: "Self", inactivatedAt: new Date("2026-10-01T00:00:00Z"), deactivatedByType: "SELF" },
    { id: "legacy-user", email: "legacy@example.com", name: "Legacy", inactivatedAt: new Date("2026-10-02T00:00:00Z"), deactivatedByType: null },
    { id: "admin-user", email: "admin@example.com", name: "Admin", inactivatedAt: new Date("2026-10-03T00:00:00Z"), deactivatedByType: "ADMIN" },
  ];

  const prisma = {
    user: {
      findMany: async (args: { where: Record<string, unknown> }) => {
        capturedWhere = args.where;
        return rows.filter((row) => row.deactivatedByType !== "ADMIN");
      },
    },
  } as unknown as PrismaClient;

  const repo = new PrismaInactiveAccountPurgeRepository(prisma);
  const result = await repo.findInactiveUsersBatch({
    cutoffDate: new Date("2026-11-15T00:00:00Z"),
    limit: 50,
    excludeUserIds: [],
  });

  assert.deepEqual(
    result.map((r) => r.id),
    ["self-user", "legacy-user"],
  );
  assert.deepEqual(capturedWhere?.OR, [
    { deactivatedByType: null },
    { NOT: { deactivatedByType: "ADMIN" } },
  ]);
});

test("PrismaOperationalFailureRecorder sanitiza errorMessage/metadata e nunca propaga exceções em falha de persistência", async () => {
  const longMessage = "Falha crítica ".repeat(60);
  assert.equal(sanitizeOperationalErrorMessage(new Error(longMessage)).length, 500);
  assert.ok(sanitizeOperationalErrorMessage(new Error(longMessage)).endsWith("..."));

  const cleanMeta = sanitizeOperationalMetadata({
    subject: "Teste",
    password: "123",
    token: "abc",
    nested: {
      authorization: "Bearer xyz",
      cookie: "a=b",
      resetUrl: "https://x/reset?token=1",
      reactivationUrl: "https://x/reactivate?token=2",
      apiKey: "re_123",
      code: "654321",
      secret: "top",
      safeField: "ok",
    },
    items: [{ passwordHash: "h", safe: 42 }],
  });

  assert.deepEqual(cleanMeta, {
    subject: "Teste",
    nested: { safeField: "ok" },
    items: [{ safe: 42 }],
  });

  const createdPayloads: Array<Record<string, unknown>> = [];
  const recorder = new PrismaOperationalFailureRecorder(
    {
      operationalFailure: {
        create: async (args: { data: Record<string, unknown> }) => {
          createdPayloads.push(args.data);
          return args.data;
        },
      },
    } as unknown as PrismaOperationalFailureClient,
    noopLogger,
  );

  await recorder.record({
    source: OperationalFailureSource.EMAIL,
    severity: OperationalFailureSeverity.ERROR,
    operation: "sendAccessInvite",
    userId: "not-a-uuid",
    entityType: "invite",
    entityId: "raw-id-1",
    errorCode: "rate_limit_exceeded",
    errorMessage: longMessage,
    metadata: {
      token: "secret-token",
      attempt: 1,
    },
  });

  assert.equal(createdPayloads.length, 1);
  assert.equal(createdPayloads[0]?.userId, null);
  assert.equal(createdPayloads[0]?.entityId, null);
  assert.equal((createdPayloads[0]?.errorMessage as string).length, 500);
  assert.deepEqual(createdPayloads[0]?.metadata, {
    attempt: 1,
    rawEntityId: "raw-id-1",
  });

  // Best-effort: erro ao gravar no banco não propaga e registra warning
  const warnings: string[] = [];
  const logger: AppLogger = {
    ...noopLogger,
    warn: (input) => warnings.push(input.event),
  };
  const failingRecorder = new PrismaOperationalFailureRecorder(
    {
      operationalFailure: {
        create: async () => {
          throw new Error("Banco indisponível");
        },
      },
    } as unknown as PrismaOperationalFailureClient,
    logger,
  );

  await failingRecorder.record({
    source: OperationalFailureSource.NOTIFICATION,
    operation: "emit",
    errorMessage: "falha original",
  });
  assert.deepEqual(warnings, ["observability.failure_record.failed"]);
});

test("Produtores instrumentam OperationalFailureRecorder: Resend, Notificações, Recorrências (+ saúde) e Expurgo", async () => {
  const recorded: RecordOperationalFailureInput[] = [];
  const recorder: IOperationalFailureRecorder = {
    record: async (input) => {
      recorded.push(input);
    },
  };

  // 1. ResendEmailProvider (EMAIL)
  const resendProvider = new ResendEmailProvider(
    {
      emails: {
        send: async () => ({
          data: null,
          error: { name: "validation_error", message: "Domínio inválido", statusCode: 422 },
        }),
      },
    } as unknown as Pick<Resend, "emails">,
    "no-reply@minhacarteira.app",
    undefined,
    recorder,
  );
  await assert.rejects(
    resendProvider.sendAccessInvite({
      email: "guest@example.com",
      loginUrl: "https://app.example/login?email=guest@example.com",
      expiresInHours: 24,
    }),
    AppError,
  );

  // 2. NotificationsService (NOTIFICATION)
  const notifService = new NotificationsService(
    {
      getPreferences: async () => {
        throw new Error("Erro ao consultar preferências");
      },
    } as unknown as INotificationRepository,
    noopLogger,
    recorder,
  );
  await notifService.emit({
    userId: USER_ID,
    category: NotificationCategory.FINANCE,
    type: NotificationType.BUDGET_WARNING_80,
    title: "Alerta",
    message: "Teste",
  });

  // 3. Recorrências: falha + saúde da regra + falha em notifyGeneratedBestEffort + sucesso limpa erro
  const failureCalls: Array<{ recurringId: string; errorMessage: string }> = [];
  const processingRepo: IRecurringProcessingRepository = {
    findDueRuleBatch: async ({ cursor }) =>
      cursor
        ? []
        : [
            { id: RULE_ID, userId: USER_ID, nextRunDate: "2026-12-20" },
            { id: "33333333-3333-4333-8333-333333333333", userId: USER_ID, nextRunDate: "2026-12-20" },
          ],
    processSingleRule: async ({ recurringId }): Promise<ProcessSingleRuleResult> => {
      if (recurringId === RULE_ID) {
        throw new Error("Conta travada no banco");
      }
      return {
        status: "PROCESSED",
        recurringId,
        userId: USER_ID,
        recurringName: "Internet",
        type: TransactionType.EXPENSE,
        amount: 100,
        occurrenceDatesGenerated: ["2026-12-20"],
        lastOccurrenceDate: "2026-12-20",
        closedAfterRun: false,
        categoryIdUsed: null,
        lastTransactionId: "tx-1",
      };
    },
    processRuleNow: async (): Promise<ProcessRuleNowResult> => {
      throw new Error("unused");
    },
    recordRuleFailure: async (params) => {
      failureCalls.push({ recurringId: params.recurringId, errorMessage: params.errorMessage });
    },
  };

  const failingNotifyService = {
    notifyRecurringTransactionGenerated: async () => {
      throw new Error("Notificação indisponível");
    },
  } as unknown as NotificationsService;

  const recurringService = new ProcessDueRecurringTransactionsService(
    processingRepo,
    new InProcessBoundedDispatcher(2),
    noopLogger,
    failingNotifyService,
    recorder,
  );
  const recurringSummary = await recurringService.execute(new Date("2026-12-20T12:00:00.000Z"));
  assert.equal(recurringSummary.rulesFailed, 1);
  assert.equal(recurringSummary.rulesProcessed, 1);
  assert.deepEqual(failureCalls, [{ recurringId: RULE_ID, errorMessage: "Conta travada no banco" }]);

  // Verifica que PrismaRecurringProcessingRepository limpa erro em sucesso e incrementa em recordRuleFailure
  const ruleUpdates: Array<Record<string, unknown>> = [];
  const updateManyCalls: Array<Record<string, unknown>> = [];
  const prismaProcessingRepo = new PrismaRecurringProcessingRepository({
    $queryRaw: (async () => []) as never,
    recurringTransaction: {
      updateMany: async (args: { data: Record<string, unknown> }) => {
        updateManyCalls.push(args.data);
        return { count: 1 };
      },
    } as never,
    $transaction: (async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        $queryRaw: (async () => [{ id: RULE_ID }]) as never,
        recurringTransaction: {
          findUnique: async () =>
            ({
              id: RULE_ID,
              userId: USER_ID,
              accountId: "acc-1",
              categoryId: null,
              name: "Água",
              description: null,
              amount: "80.00",
              type: "EXPENSE",
              frequency: RecurringFrequency.MONTHLY,
              interval: 1,
              startDate: new Date("2026-12-01T00:00:00.000Z"),
              endDate: new Date("2026-12-01T00:00:00.000Z"),
              nextRunDate: new Date("2026-12-01T00:00:00.000Z"),
              status: RecurringTransactionStatus.ACTIVE,
              inactivatedAt: null,
              deletedAt: null,
              createdAt: new Date("2026-11-01T00:00:00.000Z"),
              updatedAt: new Date("2026-11-01T00:00:00.000Z"),
              user: { status: "ACTIVE" },
              account: { id: "acc-1", status: "ACTIVE" },
              category: null,
            }) as never,
          findFirst: async () => null,
          update: async (args: { data: Record<string, unknown> }) => {
            ruleUpdates.push(args.data);
            return args.data as never;
          },
        },
        transaction: {
          findFirst: async () => null,
          create: async () => ({}) as never,
          update: async () => ({}) as never,
        },
        account: { update: async () => ({}) as never },
      })),
  } as unknown as PrismaRecurringProcessingClient);

  const runAt = new Date("2026-12-20T12:00:00.000Z");
  await prismaProcessingRepo.processSingleRule({
    recurringId: RULE_ID,
    asOfDate: "2026-12-20",
    maxOccurrences: 5,
    now: runAt,
  });
  assert.equal(ruleUpdates[0]?.lastProcessedAt, runAt);
  assert.equal(ruleUpdates[0]?.consecutiveFailures, 0);
  assert.equal(ruleUpdates[0]?.lastErrorAt, null);
  assert.equal(ruleUpdates[0]?.lastErrorMessage, null);

  await prismaProcessingRepo.recordRuleFailure({
    recurringId: RULE_ID,
    errorMessage: "Erro SQL",
    at: runAt,
  });
  assert.deepEqual(updateManyCalls[0], {
    consecutiveFailures: { increment: 1 },
    lastErrorAt: runAt,
    lastErrorMessage: "Erro SQL",
    updatedAt: runAt,
  });

  // 4. PurgeInactiveAccountsService (ACCOUNT_PURGE: storage_deferred, db_failed, email_failed)
  const purgeCandidates = [
    { id: "44444444-4444-4444-8444-444444444444", email: "s@example.com", name: "S", inactivatedAt: new Date("2026-10-01T00:00:00Z") },
    { id: "55555555-5555-4555-8555-555555555555", email: "d@example.com", name: "D", inactivatedAt: new Date("2026-10-02T00:00:00Z") },
    { id: "66666666-6666-4666-8666-666666666666", email: "e@example.com", name: "E", inactivatedAt: new Date("2026-10-03T00:00:00Z") },
  ];
  const deletedPurgeUsers = new Set<string>();
  const purgeRepo: IInactiveAccountPurgeRepository = {
    findInactiveUsersBatch: async ({ excludeUserIds, limit }) =>
      purgeCandidates
        .filter((c) => !deletedPurgeUsers.has(c.id) && !excludeUserIds.includes(c.id))
        .slice(0, limit),
    listUserStoredFiles: async (userId) =>
      userId.startsWith("4444") ? [{ id: "f1", storageKey: "k1" }] : [],
    purgeUserAccount: async (userId) => {
      if (userId.startsWith("5555")) {
        throw new Error("FK violation simulada");
      }
      deletedPurgeUsers.add(userId);
      return { transferredGroupsCount: 0 };
    },
  };

  const purgeService = new PurgeInactiveAccountsService(
    purgeRepo,
    {
      delete: async () => {
        throw new Error("R2 timeout");
      },
    },
    {
      sendAccountDeleted: async () => {
        throw new Error("Resend fora do ar");
      },
    },
    noopLogger,
    recorder,
  );

  const purgeSummary = await purgeService.purgeExpiredAccounts(new Date("2026-12-28T00:00:00Z"));
  assert.equal(purgeSummary.deferredCount, 1);
  assert.equal(purgeSummary.failedCount, 1);
  assert.equal(purgeSummary.deletedCount, 1);
  assert.equal(purgeSummary.emailFailedCount, 1);

  assert.deepEqual(
    recorded.map((item) => ({
      source: item.source,
      operation: item.operation,
      userId: item.userId ?? null,
    })),
    [
      { source: OperationalFailureSource.EMAIL, operation: "sendAccessInvite", userId: null },
      { source: OperationalFailureSource.NOTIFICATION, operation: "emit", userId: USER_ID },
      { source: OperationalFailureSource.RECURRING_PROCESSING, operation: "processSingleRule", userId: USER_ID },
      { source: OperationalFailureSource.NOTIFICATION, operation: "notifyGeneratedBestEffort", userId: USER_ID },
      { source: OperationalFailureSource.ACCOUNT_PURGE, operation: "storage_deferred", userId: "44444444-4444-4444-8444-444444444444" },
      { source: OperationalFailureSource.ACCOUNT_PURGE, operation: "db_failed", userId: "55555555-5555-4555-8555-555555555555" },
      { source: OperationalFailureSource.ACCOUNT_PURGE, operation: "email_failed", userId: null },
    ],
  );
});
