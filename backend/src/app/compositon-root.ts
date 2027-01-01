import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { BcryptPasswordHasher } from "../shared/infrastructure/security/bcrypt-password-hasher.js";
import prisma from "../shared/infrastructure/database/prisma-client.js";
import { isSwaggerEnabledForEnvironment } from "../shared/presentation/docs/swagger.routes.js";
import { PrismaUsersRepository } from "../modules/users/infrastructure/repositories/users.repository.js";
import { UserService } from "../modules/users/application/services/users.service.js";
import {
  InactiveAccountsPurgeScheduler,
  PrismaInactiveAccountPurgeRepository,
  PrismaUserOnboardingRepository,
  PurgeInactiveAccountsService,
  UserOnboardingService,
} from "../modules/users/index.js";
import { JsonWebTokenProvider } from "../modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { Sha256TokenHasher } from "../modules/auth/infrastructure/security/sha256-token.hasher.js";
import { PrismaRefreshTokenRepository } from "../modules/auth/infrastructure/repositories/refresh-token.repository.js";
import { AuthService } from "../modules/auth/application/services/auth.service.js";
import { StorageService, PrismaStoredFileRepository, createR2Client, R2StorageService } from "../modules/storage/index.js";
import { createAuthRouter } from "../modules/auth/presentation/routes/auth.routes.js";
import { createUsersRouter } from "../modules/users/presentation/routes/users.routes.js";
import {
  AccountsService,
  PrismaAccountRepository,
  createAccountsRouter,
} from "../modules/accounts/index.js";
import {
  CategoriesService,
  PrismaCategoryRepository,
  createCategoriesRouter,
} from "../modules/categories/index.js";
import {
  TransactionsService,
  PrismaTransactionRepository,
  createTransactionsRouter,
} from "../modules/transactions/index.js";
import {
  GoalsService,
  PrismaGoalRepository,
  PrismaGoalContributionRepository,
  createGoalsRouter,
} from "../modules/goals/index.js";
import {
  AutoRenewBudgetsService,
  BudgetAutoRenewalScheduler,
  BudgetsService,
  PrismaBudgetRepository,
  createBudgetsRouter,
} from "../modules/budgets/index.js";
import {
  DashboardService,
  PrismaDashboardRepository,
  createDashboardRouter,
} from "../modules/dashboard/index.js";
import {
  FriendshipsService,
  PrismaFriendshipRepository,
  createFriendshipsRouter,
} from "../modules/friendships/index.js";
import {
  GroupsService,
  PrismaGroupRepository,
  PrismaGroupMemberRepository,
  PrismaGroupContributionRepository,
  createGroupsRouter,
} from "../modules/groups/index.js";
import {
  InProcessBoundedDispatcher,
  PrismaRecurringProcessingRepository,
  PrismaRecurringTransactionRepository,
  ProcessDueRecurringTransactionsService,
  RECURRING_BATCH_CONCURRENCY,
  RecurringTransactionsScheduler,
  RecurringTransactionsService,
  createRecurringTransactionsRouter,
} from "../modules/recurring-transactions/index.js";
import {
  NotificationsService,
  PrismaNotificationRepository,
  createNotificationsRouter,
} from "../modules/notifications/index.js";
import {
  AdminAuditService,
  AdminService,
  PrismaAdminRepository,
  createAdminRouter,
} from "../modules/admin/index.js";
import { JobExecutionLock } from "../shared/application/concurrency/job-execution-lock.js";
import { createPinoAppLogger } from "../shared/infrastructure/logging/pino-app-logger.js";
import { PrismaOperationalFailureRecorder } from "../shared/infrastructure/observability/prisma-operational-failure.recorder.js";
import { createApp } from "./app.js";
import { ResendEmailProvider } from "../shared/infrastructure/providers/email/resend-email.provider.js";
import { CryptoTokenGenerator } from "../modules/auth/infrastructure/security/crypto-token.generator.js";
import { InMemoryPasswordResetRateLimiter } from "../modules/auth/infrastructure/security/in-memory-password-reset-rate-limiter.js";
import { PrismaAccessInviteRepository } from "../modules/auth/infrastructure/repositories/access-invite.repository.js";
import { PrismaChallengeRepository } from "../modules/auth/infrastructure/repositories/challenge.repository.js";
import { HttpGoogleOAuthClient, PrismaOAuthAccountRepository } from "../modules/auth/index.js";

export function createCompositionRoot() {
  const logger = createPinoAppLogger();
  const failureRecorder = new PrismaOperationalFailureRecorder(prisma, logger);
  const passwordHasher = new BcryptPasswordHasher(Number(process.env.BCRYPT_SALT_ROUNDS ?? 12));
  const usersRepository = new PrismaUsersRepository(prisma);
  const oauthAccountRepository = new PrismaOAuthAccountRepository(prisma);
  const googleOAuthClient = new HttpGoogleOAuthClient();
  const challengRepository = new PrismaChallengeRepository(prisma);
  const accessInviteRepository = new PrismaAccessInviteRepository(prisma);
  const refreshTokenRepository = new PrismaRefreshTokenRepository(prisma);
  const r2 = createR2Client({
    accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ID ?? "",
    endpoint: process.env.CLOUDFLARE_R2_ENDPOINT ?? "",
    bucket: process.env.CLOUDFLARE_R2_BUCKET_NAME ?? "",
  });
  const storageService = new StorageService(new PrismaStoredFileRepository(), new R2StorageService(r2.client, r2.bucket));
  const userService = new UserService(
    usersRepository,
    storageService,
    logger,
    passwordHasher,
    prisma,
    oauthAccountRepository,
  );
  const jwtProvider = new JsonWebTokenProvider(process.env.JWT_SECRET);
  const tokenHasher = new Sha256TokenHasher();
  const allowedOrigins = configuredOrigins();
  const frontendUrl = requiredFrontendUrl();
  const emailProvider = new ResendEmailProvider(
    new Resend(requiredEnvironment("RESEND_API_KEY")),
    requiredEnvironment("RESEND_FROM_EMAIL"),
    undefined,
    failureRecorder,
  );
  const notificationRepository = new PrismaNotificationRepository(prisma);
  const notificationsService = new NotificationsService(notificationRepository, logger, failureRecorder);
  const notificationsRouter = createNotificationsRouter(
    notificationsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const authService = new AuthService(
    refreshTokenRepository,
    tokenHasher,
    passwordHasher,
    userService,
    jwtProvider,
    prisma,
    challengRepository,
    {
      emailProvider,
      tokenGenerator: new CryptoTokenGenerator(),
      rateLimiter: new InMemoryPasswordResetRateLimiter(),
      frontendUrl,
      logger,
    },
    notificationsService,
    accessInviteRepository,
    oauthAccountRepository,
    googleOAuthClient,
  );
  const authRouter = createAuthRouter(
    authService,
    tokenHasher,
    jwtProvider,
    userService,
    refreshTokenRepository,
    allowedOrigins,
    frontendUrl,
  );
  const userOnboardingRepository = new PrismaUserOnboardingRepository(prisma);
  const userOnboardingService = new UserOnboardingService(userOnboardingRepository, logger);
  const usersRouter = createUsersRouter(
    userService,
    jwtProvider,
    refreshTokenRepository,
    allowedOrigins,
    userOnboardingService,
  );
  const accountRepository = new PrismaAccountRepository(prisma);
  const accountsService = new AccountsService(accountRepository, logger);
  const accountsRouter = createAccountsRouter(
    accountsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const categoryRepository = new PrismaCategoryRepository(prisma);
  const categoriesService = new CategoriesService(categoryRepository, logger);
  const categoriesRouter = createCategoriesRouter(
    categoriesService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const transactionRepository = new PrismaTransactionRepository(prisma);
  const transactionsService = new TransactionsService(
    transactionRepository,
    accountsService,
    categoriesService,
    logger,
    notificationsService,
  );
  const transactionsRouter = createTransactionsRouter(
    transactionsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const goalRepository = new PrismaGoalRepository(prisma);
  const goalContributionRepository = new PrismaGoalContributionRepository(prisma);
  const goalsService = new GoalsService(
    goalRepository,
    goalContributionRepository,
    notificationsService,
    categoriesService,
  );
  const goalsRouter = createGoalsRouter(
    goalsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const budgetRepository = new PrismaBudgetRepository(prisma);
  const autoRenewBudgetsService = new AutoRenewBudgetsService(budgetRepository, logger);
  const budgetsService = new BudgetsService(
    budgetRepository,
    categoriesService,
    logger,
    autoRenewBudgetsService,
  );
  const budgetsRouter = createBudgetsRouter(
    budgetsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const dashboardRepository = new PrismaDashboardRepository(prisma);
  const dashboardService = new DashboardService(dashboardRepository, budgetsService, logger);
  const dashboardRouter = createDashboardRouter(
    dashboardService,
    jwtProvider,
    refreshTokenRepository,
    userService,
  );
  const friendshipRepository = new PrismaFriendshipRepository(prisma);
  const friendshipsService = new FriendshipsService(
    friendshipRepository,
    {
      emailProvider,
      frontendUrl: requiredFrontendUrl(),
      logger,
    },
    notificationsService,
  );
  const friendshipsRouter = createFriendshipsRouter(
    friendshipsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const groupRepository = new PrismaGroupRepository(prisma);
  const groupMemberRepository = new PrismaGroupMemberRepository(prisma);
  const groupContributionRepository = new PrismaGroupContributionRepository(prisma);
  const groupsService = new GroupsService(
    groupRepository,
    groupMemberRepository,
    groupContributionRepository,
    friendshipsService,
    notificationsService,
  );
  const groupsRouter = createGroupsRouter(
    groupsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const recurringTransactionRepository = new PrismaRecurringTransactionRepository(prisma);
  const recurringProcessingRepository = new PrismaRecurringProcessingRepository(prisma);
  const recurringTransactionsService = new RecurringTransactionsService(
    recurringTransactionRepository,
    accountsService,
    categoriesService,
    logger,
    recurringProcessingRepository,
    notificationsService,
  );
  const recurringJobLock = new JobExecutionLock();
  const purgeJobLock = new JobExecutionLock();
  const budgetAutoRenewalLock = new JobExecutionLock();
  const budgetAutoRenewalScheduler = new BudgetAutoRenewalScheduler(
    autoRenewBudgetsService,
    logger,
    budgetAutoRenewalLock,
  );
  const processDueRecurringTransactionsService = new ProcessDueRecurringTransactionsService(
    recurringProcessingRepository,
    new InProcessBoundedDispatcher(RECURRING_BATCH_CONCURRENCY),
    logger,
    notificationsService,
    failureRecorder,
  );
  const recurringTransactionsScheduler = new RecurringTransactionsScheduler(
    processDueRecurringTransactionsService,
    logger,
    recurringJobLock,
  );
  const recurringTransactionsRouter = createRecurringTransactionsRouter(
    recurringTransactionsService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const inactiveAccountPurgeRepository = new PrismaInactiveAccountPurgeRepository(prisma);
  const purgeInactiveAccountsService = new PurgeInactiveAccountsService(
    inactiveAccountPurgeRepository,
    storageService,
    emailProvider,
    logger,
    failureRecorder,
  );
  const inactiveAccountsPurgeScheduler = new InactiveAccountsPurgeScheduler(
    purgeInactiveAccountsService,
    logger,
    purgeJobLock,
  );
  const adminRepository = new PrismaAdminRepository(prisma);
  const adminAuditService = new AdminAuditService(adminRepository, logger);
  const adminService = new AdminService({
    repository: adminRepository,
    auditService: adminAuditService,
    authService,
    processDueRecurringService: processDueRecurringTransactionsService,
    purgeInactiveAccountsService,
    recurringJobLock,
    purgeJobLock,
    logger,
    storageProvider: storageService,
  });
  const adminRouter = createAdminRouter(
    adminService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    allowedOrigins,
  );
  const app = createApp({
    logger,
    authRouter,
    usersRouter,
    accountsRouter,
    categoriesRouter,
    transactionsRouter,
    goalsRouter,
    budgetsRouter,
    dashboardRouter,
    friendshipsRouter,
    groupsRouter,
    recurringTransactionsRouter,
    notificationsRouter,
    adminRouter,
    allowedOrigins,
    enableSwagger: isSwaggerEnabledForEnvironment(process.env.NODE_ENV),
  });

  return {
    app,
    logger,
    inactiveAccountsPurgeScheduler,
    recurringTransactionsScheduler,
    budgetAutoRenewalScheduler,
  };
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`A variável de ambiente ${name} é obrigatória.`);
  return value;
}

function requiredFrontendUrl(): string {
  const value = requiredEnvironment("FRONTEND_URL");
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") throw new Error();
    return parsed.toString();
  } catch {
    throw new Error("A variável de ambiente FRONTEND_URL deve conter uma URL HTTPS válida.");
  }
}

function configuredOrigins(): string[] {
  const value = requiredEnvironment("FRONTEND_ORIGINS");
  const origins = value
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (origins.length === 0) {
    throw new Error("A variável de ambiente FRONTEND_ORIGINS deve conter ao menos uma origem.");
  }
  return origins;
}
