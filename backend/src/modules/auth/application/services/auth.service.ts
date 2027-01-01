import type { JwtProvider, PasswordResetRateLimiter, TokenGenerator, TokenHasher, LogoutSessionInput, RefreshSessionInput, RefreshSessionOutput } from "../contracts/auth.contracts.js";
import type { GoogleOAuthClient } from "../contracts/google-oauth.contract.js";
import type { IRefreshTokenRepository } from "../../domain/interfaces/refresh-tokens-repository.interface.js";
import {
  ACCESS_INVITE_TTL_HOURS,
  ACCESS_INVITE_TTL_MS,
  ACCOUNT_REACTIVATION_MAX_ATTEMPTS,
  ACCOUNT_REACTIVATION_TOKEN_TTL_MS,
  MFA_CODE_LENGTH,
  PASSWORD_RESET_MAX_ATTEMPTS,
  PASSWORD_RESET_TOKEN_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
} from "../../domain/constants/auth.constants.js";
import { CHALLENGE_FLOW_POLICIES } from "../../domain/constants/challenge-policies.js";
import { Challenge } from "../../domain/entities/challenge.entity.js";
import { RefreshToken } from "../../domain/entities/refresh-token.entity.js";
import type { IAccessInviteRepository } from "../../domain/interfaces/access-invite-repository.interface.js";
import type { IOAuthAccountRepository } from "../../domain/interfaces/oauth-account-repository.interface.js";
import type { ChallengeMetadata, ChallengeTokenPayloadMetadata, RequestMetadata } from "../../domain/interfaces/auth.interfaces.js";
import type { LoginInput } from "../dto/login.dto.js";
import type {
  IdentifyEmailInput,
  IdentifyEmailOutput,
  OnboardingStatusOutput,
  RequestMfaInput,
  RequestMfaOutput,
  ValidateMfaInput,
  ValidateMfaOutput,
} from "../dto/mfa.dto.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { AccessInviteStatus, OAuthProvider, RefreshTokenRevokeReason } from "../../domain/enums/auth.enums.js";
import type { PasswordHasher } from "../../../../shared/application/security/password-hasher.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type { EmailProvider } from "../../../../shared/application/contracts/email-provider.contract.js";
import type { IChallengeRepository } from "../../domain/interfaces/challenge-repository.interface.js";
import { ChallengePurpose, ChallengeStatus, ChallengeSubjectType } from "../../domain/enums/auth.enums.js";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { UserStatus as PrismaUserStatus } from "../../../../../generated/prisma/enums.js";
import { PrismaAccessInviteRepository, type PrismaAccessInviteScope } from "../../infrastructure/repositories/access-invite.repository.js";
import { PrismaOAuthAccountRepository, type PrismaOAuthAccountClient } from "../../infrastructure/repositories/oauth-account.repository.js";
import { PrismaRefreshTokenRepository } from "../../infrastructure/repositories/refresh-token.repository.js";
import { PrismaChallengeRepository } from "../../infrastructure/repositories/challenge.repository.js";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { RegisterUserInput, RegisterUserOutput } from "../../../users/index.js";
import { PrismaUsersRepository, type PrismaUsersClient } from "../../../users/infrastructure/repositories/users.repository.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import { UserDeactivationSource, UserRoles, UserStatus } from "../../../users/domain/enums/users.enums.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import {
  NotificationCategory,
  NotificationType,
} from "../../../notifications/domain/enums/notification.enums.js";

export interface RequestPasswordResetInput {
  email: string;
  metadata: RequestMetadata;
}

export interface ConfirmPasswordResetInput {
  token: string;
  password: string;
  passwordConfirmation: string;
  metadata: RequestMetadata;
}

export interface AuthEmailDependencies {
  emailProvider: EmailProvider;
  tokenGenerator: TokenGenerator;
  rateLimiter: PasswordResetRateLimiter;
  frontendUrl: string;
  logger: AppLogger;
}

export interface SendAccessInviteInput {
  actorUserId: string;
  email: string;
}

export interface SendAccessInviteOutput {
  id: string;
  email: string;
  status: AccessInviteStatus;
  expiresAt: string;
  createdAt: string;
}

export interface RegisterOAuthContext {
  email: string;
  provider: OAuthProvider;
  providerAccountId: string;
}

export interface StartGoogleOAuthOutput {
  authorizationUrl: string;
  stateToken: string;
}

export interface GoogleOAuthCallbackInput {
  code?: string | undefined;
  state?: string | undefined;
  stateToken?: string | undefined;
  providerError?: string | undefined;
  metadata: RequestMetadata;
}

export type GoogleOAuthErrorCode =
  | "oauth_unavailable"
  | "cancelled"
  | "invalid_state"
  | "oauth_failed";

export type GoogleOAuthCallbackResult =
  | {
      outcome: "authenticated";
      accessToken: string;
      refreshToken: string;
    }
  | {
      outcome: "onboarding";
      onboardingToken: string;
      email: string;
    }
  | {
      outcome: "inactive";
      email: string;
      inactivatedAt: string | null;
    }
  | {
      outcome: "suspended";
    }
  | {
      outcome: "invite_restricted";
      reason: "INVITE_ONLY" | "INVITE_EXPIRED";
    }
  | {
      outcome: "error";
      oauthError: GoogleOAuthErrorCode;
    };

export class AuthService {
  constructor(
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly tokenHasher: TokenHasher,
    private readonly passwordHasher: PasswordHasher,
    private readonly userService: UserService,
    private readonly jwtProvider: JwtProvider,
    private readonly prisma: PrismaClient,
    private readonly challengeRepository: IChallengeRepository,
    private readonly emailFlows?: AuthEmailDependencies,
    private readonly notificationsService?: NotificationsService,
    private readonly accessInviteRepository?: IAccessInviteRepository,
    private readonly oauthAccountRepository?: IOAuthAccountRepository,
    private readonly googleOAuthClient?: GoogleOAuthClient,
  ) { }

  async requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
    const dependencies = this.requireEmailFlows();
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = new Date();
    const metadata = snapshotMetadata(input.metadata);
    if (!dependencies.rateLimiter.consume(normalizedEmail, metadata.ipAddress ?? "desconhecido", now)) return;

    const recipient = await this.userService.findActivePasswordResetRecipient(normalizedEmail);
    if (!recipient) return;

    const challengeId = randomUUID();
    const secret = dependencies.tokenGenerator.generate();
    const secretHash = await this.tokenHasher.hash(secret);
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_MS);
    const challenge = new Challenge({
      id: challengeId,
      purpose: ChallengePurpose.PASSWORD_RESET,
      subjectType: ChallengeSubjectType.USER,
      subjectId: recipient.id,
      secretHash,
      status: ChallengeStatus.REQUESTED,
      attempts: 0,
      maxAttempts: PASSWORD_RESET_MAX_ATTEMPTS,
      metadata: { issued: metadata, consumed: null },
      expiresAt,
      consumedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await this.challengeRepository.save(challenge);

    const resetUrl = new URL("/reset-password", dependencies.frontendUrl);
    resetUrl.searchParams.set("token", `${challengeId}.${secret}`);
    try {
      await dependencies.emailProvider.sendPasswordReset({ email: recipient.email, resetUrl: resetUrl.toString() });
      dependencies.logger.info({
        event: "auth.password-reset.requested",
        module: "auth",
        message: "Solicitação de redefinição de senha registrada",
        context: { operation: "requestPasswordReset", userId: recipient.id },
      });
    } catch {
      try {
        await this.challengeRepository.markFailed(challengeId, new Date());
      } catch {
        dependencies.logger.error({
          event: "auth.password-reset.email-failed",
          module: "auth",
          message: "Falha ao registrar o estado de falha do envio de recuperação",
          context: { operation: "requestPasswordReset", userId: recipient.id },
        });
        return;
      }
      dependencies.logger.warn({
        event: "auth.password-reset.email-failed",
        module: "auth",
        message: "O serviço de e-mail não entregou o link de recuperação",
        context: { operation: "requestPasswordReset", userId: recipient.id },
      });
    }
  }

  async confirmPasswordReset(input: ConfirmPasswordResetInput): Promise<void> {
    const dependencies = this.requireEmailFlows();
    if (input.password !== input.passwordConfirmation || input.password.length < 8) {
      throw new AppError({ status: 400, code: ErrorCode.VALIDATION_ERROR, message: "A senha e a confirmação devem corresponder e possuir pelo menos 8 caracteres." });
    }
    const [challengeId, secret, ...extra] = input.token.split(".");
    if (!challengeId || !secret || extra.length > 0) throw invalidResetToken();
    const now = new Date();
    const consumedMetadata: ChallengeMetadata = {
      issued: snapshotMetadata(input.metadata),
      consumed: snapshotMetadata(input.metadata),
    };

    const resetResult = await this.prisma.$transaction(async (transaction) => {
      const challenges = new PrismaChallengeRepository(transaction);
      const refreshTokens = new PrismaRefreshTokenRepository(transaction);
      const challenge = await challenges.findById(challengeId);
      const subjectId = challenge?.subjectId ?? null;
      if (!challenge || !subjectId || challenge.purpose !== ChallengePurpose.PASSWORD_RESET
        || challenge.subjectType !== ChallengeSubjectType.USER
        || !challenge.isUsableAt(now)) return null;

      if (!await this.tokenHasher.matches(secret, challenge.secretHash)) {
        await challenges.registerInvalidAttempt(challengeId, now);
        return null;
      }

      const recipient = await transaction.user.findFirst({
        where: { id: subjectId, status: PrismaUserStatus.ACTIVE },
        select: { email: true, passwordHash: true },
      });
      if (!recipient) return null;

      if (
        recipient.passwordHash !== null &&
        await this.passwordHasher.compare(input.password, recipient.passwordHash)
      ) {
        throw samePasswordAsCurrent();
      }

      if (!await challenges.completeIfUsable(challengeId, {
        issued: challenge.metadata.issued,
        consumed: consumedMetadata.consumed,
      }, now)) return null;

      const passwordHash = await this.passwordHasher.hash(input.password);
      const updatedUser = await transaction.user.updateMany({
        where: { id: subjectId, status: PrismaUserStatus.ACTIVE },
        data: { passwordHash, updatedAt: now },
      });
      if (updatedUser.count !== 1) throw invalidResetToken();
      await refreshTokens.revokeAllFromUser(
        subjectId,
        now,
        RefreshTokenRevokeReason.PASSWORD_RESET,
      );
      return { email: recipient.email, userId: subjectId };
    });

    if (!resetResult) throw invalidResetToken();
    dependencies.logger.info({
      event: "auth.password-reset.completed",
      module: "auth",
      message: "Senha redefinida e sessões anteriores revogadas",
      context: { operation: "confirmPasswordReset" },
    });
    try {
      await dependencies.emailProvider.sendPasswordChanged({ email: resetResult.email });
    } catch {
      dependencies.logger.warn({
        event: "auth.password-reset.notification-failed",
        module: "auth",
        message: "Não foi possível enviar a notificação de alteração de senha",
        context: { operation: "confirmPasswordReset" },
      });
    }

    await this.notificationsService?.emit({
      userId: resetResult.userId,
      category: NotificationCategory.SECURITY,
      type: NotificationType.PASSWORD_CHANGED,
      title: "Senha alterada com sucesso",
      message:
        "Sua senha de acesso foi redefinida. Se não foi você, altere suas credenciais imediatamente.",
      actionUrl: "/settings",
    });
  }

  async requestAccountReactivation(input: RequestPasswordResetInput): Promise<void> {
    const dependencies = this.requireEmailFlows();
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = new Date();
    const metadata = snapshotMetadata(input.metadata);
    if (!dependencies.rateLimiter.consume(normalizedEmail, metadata.ipAddress ?? "desconhecido", now)) return;

    const recipient = await this.userService.findInactiveAccountReactivationRecipient(normalizedEmail);
    if (!recipient || recipient.deactivatedByType === UserDeactivationSource.ADMIN) return;

    const challengeId = randomUUID();
    const secret = dependencies.tokenGenerator.generate();
    const secretHash = await this.tokenHasher.hash(secret);
    const expiresAt = new Date(now.getTime() + ACCOUNT_REACTIVATION_TOKEN_TTL_MS);
    const challenge = new Challenge({
      id: challengeId,
      purpose: ChallengePurpose.ACCOUNT_REACTIVATION,
      subjectType: ChallengeSubjectType.USER,
      subjectId: recipient.id,
      secretHash,
      status: ChallengeStatus.REQUESTED,
      attempts: 0,
      maxAttempts: ACCOUNT_REACTIVATION_MAX_ATTEMPTS,
      metadata: { issued: metadata, consumed: null },
      expiresAt,
      consumedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await this.challengeRepository.save(challenge);

    const reactivationUrl = new URL("/reactivate-account", dependencies.frontendUrl);
    reactivationUrl.searchParams.set("token", `${challengeId}.${secret}`);
    try {
      await dependencies.emailProvider.sendAccountReactivation({ email: recipient.email, reactivationUrl: reactivationUrl.toString() });
      dependencies.logger.info({
        event: "auth.account-reactivation.requested",
        module: "auth",
        message: "Solicitação de reativação registrada",
        context: { operation: "requestAccountReactivation", userId: recipient.id },
      });
    } catch {
      try {
        const failedAt = new Date()
        await this.challengeRepository.markFailed(challengeId, failedAt);
      } catch {
        dependencies.logger.error({
          event: "auth.account-reactivation.email-failed",
          module: "auth",
          message: "Falha ao registrar a falha do envio de reativação",
          context: { operation: "requestAccountReactivation", userId: recipient.id },
        });
        return;
      }
      dependencies.logger.warn({
        event: "auth.account-reactivation.email-failed",
        module: "auth",
        message: "O serviço de e-mail não entregou o link de reativação",
        context: { operation: "requestAccountReactivation", userId: recipient.id },
      });
    }
  }

  async confirmAccountReactivation(input: { token: string; metadata: RequestMetadata }): Promise<void> {
    const dependencies = this.requireEmailFlows();
    const [challengeId, secret, ...extra] = input.token.split(".");
    if (!challengeId || !secret || extra.length > 0) throw invalidAccountReactivationToken();

    const now = new Date();
    const challenge = await this.challengeRepository.findById(challengeId);
    const subjectId = challenge?.subjectId ?? null;
    if (!challenge || !subjectId || challenge.purpose !== ChallengePurpose.ACCOUNT_REACTIVATION
      || challenge.subjectType !== ChallengeSubjectType.USER || !challenge.isUsableAt(now)) {
      throw invalidAccountReactivationToken();
    }

    if (!await this.tokenHasher.matches(secret, challenge.secretHash)) {
      await this.challengeRepository.registerInvalidAttemptForPurpose(
        challenge.id,
        ChallengePurpose.ACCOUNT_REACTIVATION,
        ChallengeSubjectType.USER,
        ACCOUNT_REACTIVATION_MAX_ATTEMPTS,
        now,
      );
      throw invalidAccountReactivationToken();
    }

    const deactivationSource =
      typeof this.userService.findDeactivationSourceById === "function"
        ? await this.userService.findDeactivationSourceById(subjectId)
        : (
            await this.prisma.user?.findUnique({
              where: { id: subjectId },
              select: { deactivatedByType: true },
            })
          )?.deactivatedByType ?? null;
    if (deactivationSource === UserDeactivationSource.ADMIN) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Sua conta foi suspensa pela administração. Entre em contato com o suporte.",
        details: { reason: "ACCOUNT_SUSPENDED_BY_ADMIN" },
      });
    }

    const consumedMetadata: ChallengeMetadata = {
      issued: challenge.metadata.issued,
      consumed: snapshotMetadata(input.metadata),
    };
    if (!await this.challengeRepository.completeIfUsableForPurpose(
      challenge.id,
      ChallengePurpose.ACCOUNT_REACTIVATION,
      ChallengeSubjectType.USER,
      ACCOUNT_REACTIVATION_MAX_ATTEMPTS,
      consumedMetadata,
      now,
    )) {
      throw invalidAccountReactivationToken();
    }

    if (!await this.userService.reactivateUserById(subjectId)) {
      throw invalidAccountReactivationToken();
    }

    dependencies.logger.info({
      event: "auth.account-reactivation.completed",
      module: "auth",
      message: "Conta reativada pelo link de confirmação; o usuário deverá entrar novamente",
      context: { operation: "confirmAccountReactivation", userId: subjectId },
    });
  }

  private requireEmailFlows(): AuthEmailDependencies {
    if (!this.emailFlows) {
      throw new AppError({ status: 500, code: ErrorCode.INTERNAL_ERROR, message: "Os fluxos de e-mail de autenticação não estão configurados." });
    }
    return this.emailFlows;
  }

  async login(input: LoginInput): Promise<RequestMfaOutput> {
    if (typeof input?.identifier !== "string" || !input.identifier.trim()
      || typeof input.password !== "string") {
      throw invalidCredentials();
    }

    const identifier = input.identifier.trim().toLowerCase();
    const credentials = await this.userService.findCredentialsByIdentifier(identifier);
    if (!credentials || credentials.passwordHash === null) throw invalidCredentials();

    const passwordMatches = await this.passwordHasher.compare(
      input.password,
      credentials.passwordHash,
    );
    if (!passwordMatches || credentials.status !== "ACTIVE") throw invalidCredentials();

    const user = await this.userService.findActiveUserById(credentials.id);
    if (!user || user.status !== "ACTIVE") throw invalidCredentials();

    // Emite desafio MFA somente após validar a senha para usuários cadastrados.
    return this.issueEmailMfaChallenge(
      credentials.email,
      input.metadata ?? { location: null, userAgent: null, ipAddress: null, deviceId: null },
      true,
    );
  }

  async identifyEmail(input: IdentifyEmailInput): Promise<IdentifyEmailOutput> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existingUser = await this.userService.findAuthStatusByEmail(normalizedEmail);
    if (existingUser && existingUser.status !== UserStatus.ACTIVE) {
      const inactivatedAt = existingUser.inactivatedAt ? existingUser.inactivatedAt.toISOString() : null;
      if (existingUser.deactivatedByType === UserDeactivationSource.ADMIN) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Sua conta foi suspensa pela administração. Entre em contato com o suporte.",
          details: {
            reason: "ACCOUNT_SUSPENDED_BY_ADMIN",
            inactivatedAt,
          },
        });
      }
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Sua conta está inativa. Reative-a para continuar.",
        details: {
          reason: "ACCOUNT_INACTIVE",
          inactivatedAt,
        },
      });
    }
    if (existingUser) {
      if (typeof this.userService.findAuthProfileInfoById === "function") {
        const authProfile = await this.userService.findAuthProfileInfoById(existingUser.id);
        return {
          isRegistered: true,
          hasPassword: authProfile.hasPassword,
          authProviders: authProfile.authProviders,
        };
      }
      return { isRegistered: true };
    }

    await this.assertEmailAllowedForRegistration(normalizedEmail);

    const mfa = await this.issueEmailMfaChallenge(normalizedEmail, input.metadata, false);
    return {
      isRegistered: false,
      ...mfa,
    };
  }

  /** Valida elegibilidade de convite quando invite_only_enabled estiver ativo para novo e-mail. */
  async assertEmailAllowedForRegistration(
    normalizedEmail: string,
    now: Date = new Date(),
  ): Promise<void> {
    if (!this.accessInviteRepository) return;
    const inviteOnly = await this.accessInviteRepository.isInviteOnlyEnabled();
    if (!inviteOnly) return;

    const pending = await this.accessInviteRepository.findLatestPendingByEmail(normalizedEmail);
    if (!pending) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Acesso restrito apenas a convidados neste momento.",
        details: { reason: "INVITE_ONLY" },
      });
    }
    if (pending.expiresAt.getTime() <= now.getTime()) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message:
          "Seu convite expirou após 24 horas. Solicite um novo convite para acessar o Minha Carteira.",
        details: { reason: "INVITE_EXPIRED" },
      });
    }
  }

  /** Cadastra novo usuário validando convite (quando ativo) e consumindo eventual convite pendente. */
  async registerWithInviteGuard(
    input: RegisterUserInput,
    oauthContext?: RegisterOAuthContext,
  ): Promise<RegisterUserOutput> {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (oauthContext && oauthContext.email.trim().toLowerCase() !== normalizedEmail) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "O e-mail do cadastro deve coincidir com a conta Google autenticada.",
      });
    }

    const existingUser = await this.userService.findAuthStatusByEmail(normalizedEmail);
    if (!existingUser) {
      await this.assertEmailAllowedForRegistration(normalizedEmail);
    }

    if (oauthContext) {
      const now = new Date();
      const canUsePrismaTransaction =
        typeof this.prisma?.$transaction === "function" &&
        "user" in this.prisma &&
        "userOAuthAccount" in this.prisma;

      if (canUsePrismaTransaction) {
        return this.prisma.$transaction(async (transaction) => {
          const txUsersRepo = new PrismaUsersRepository(transaction as unknown as PrismaUsersClient);
          const txOAuthRepo = new PrismaOAuthAccountRepository(
            transaction as unknown as PrismaOAuthAccountClient,
          );
          const created = await this.userService.registerUser(input, {
            allowWithoutPassword: true,
            repository: txUsersRepo,
          });
          await txOAuthRepo.create({
            userId: created.id,
            provider: oauthContext.provider,
            providerAccountId: oauthContext.providerAccountId,
            email: created.email,
            now,
          });
          if (this.accessInviteRepository) {
            if ("accessInvite" in transaction) {
              await new PrismaAccessInviteRepository(
                transaction as unknown as {
                  systemSetting: PrismaClient["systemSetting"];
                  accessInvite: PrismaAccessInviteScope["accessInvite"];
                  $transaction: PrismaClient["$transaction"];
                },
              ).markUsedByEmail(created.email, created.id, now);
            } else {
              await this.accessInviteRepository.markUsedByEmail(created.email, created.id, now);
            }
          }
          return created;
        });
      }

      const created = await this.userService.registerUser(input, {
        allowWithoutPassword: true,
      });
      await this.oauthAccountRepository?.create({
        userId: created.id,
        provider: oauthContext.provider,
        providerAccountId: oauthContext.providerAccountId,
        email: created.email,
        now,
      });
      if (this.accessInviteRepository) {
        await this.accessInviteRepository.markUsedByEmail(created.email, created.id, now);
      }
      return created;
    }

    const created = await this.userService.registerUser(input);
    if (this.accessInviteRepository) {
      await this.accessInviteRepository.markUsedByEmail(created.email, created.id, new Date());
    }
    return created;
  }

  /** Emite convite de acesso exclusivo (somente ADMIN) e envia e-mail com link pré-preenchido. */
  async sendAccessInvite(input: SendAccessInviteInput): Promise<SendAccessInviteOutput> {
    const actor = await this.userService.findActiveUserById(input.actorUserId);
    if (!actor || actor.status !== UserStatus.ACTIVE || actor.role !== UserRoles.ADMIN) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas administradores podem enviar convites de acesso.",
      });
    }

    const dependencies = this.requireEmailFlows();
    if (!this.accessInviteRepository) {
      throw new AppError({
        status: 500,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Repositório de convites de acesso não configurado.",
      });
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const existingUser = await this.userService.findAuthStatusByEmail(normalizedEmail);
    if (existingUser) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este e-mail já possui uma conta cadastrada.",
      });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ACCESS_INVITE_TTL_MS);
    const invite = await this.accessInviteRepository.replacePendingInvite({
      id: randomUUID(),
      email: normalizedEmail,
      invitedByUserId: actor.id,
      expiresAt,
      now,
    });

    const loginUrl = new URL("/login", dependencies.frontendUrl);
    loginUrl.searchParams.set("email", normalizedEmail);

    try {
      await dependencies.emailProvider.sendAccessInvite({
        email: normalizedEmail,
        loginUrl: loginUrl.toString(),
        expiresInHours: ACCESS_INVITE_TTL_HOURS,
      });
      dependencies.logger.info({
        event: "auth.access-invite.sent",
        module: "auth",
        message: "Convite de acesso enviado por e-mail",
        context: { operation: "sendAccessInvite", userId: actor.id },
      });
    } catch (error) {
      try {
        await this.accessInviteRepository.markRevoked(invite.id, new Date());
      } catch (revokeError) {
        dependencies.logger.error({
          event: "auth.access-invite.email-failed",
          module: "auth",
          message: "Falha ao revogar convite após erro de envio de e-mail",
          context: { operation: "sendAccessInvite", userId: actor.id },
          error: revokeError,
        });
      }
      dependencies.logger.warn({
        event: "auth.access-invite.email-failed",
        module: "auth",
        message: "O serviço de e-mail não entregou o convite de acesso",
        context: { operation: "sendAccessInvite", userId: actor.id },
        error,
      });
      if (error instanceof AppError) throw error;
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Não foi possível enviar o e-mail de convite.",
        cause: error,
      });
    }

    return {
      id: invite.id,
      email: invite.email,
      status: invite.status,
      expiresAt: invite.expiresAt.toISOString(),
      createdAt: invite.createdAt.toISOString(),
    };
  }

  async getOnboardingStatus(onboardingToken: string | undefined): Promise<OnboardingStatusOutput> {
    if (typeof onboardingToken !== "string" || !onboardingToken.trim()) {
      return { active: false };
    }

    let verified;
    try {
      verified = await this.jwtProvider.verifyOnboardingToken(onboardingToken);
    } catch {
      return { active: false, clearCookie: true };
    }

    if (verified.type !== "onboarding") {
      return { active: false, clearCookie: true };
    }

    const existingUser = await this.userService.findAuthStatusByEmail(verified.email);
    if (existingUser) {
      return { active: false, clearCookie: true };
    }

    return {
      active: true,
      email: verified.email,
      ...(verified.oauth
        ? {
            oauthProvider: verified.oauth.provider,
            suggestedName: verified.oauth.suggestedName,
          }
        : {}),
    };
  }

  /** Retorna a política pública de acesso necessária para parametrizar a tela de login. */
  async getPublicAccessPolicy(): Promise<{ inviteOnlyEnabled: boolean }> {
    const inviteOnlyEnabled = this.accessInviteRepository
      ? await this.accessInviteRepository.isInviteOnlyEnabled()
      : false;
    return { inviteOnlyEnabled };
  }

  /** Inicia o fluxo OAuth 2.0 + PKCE gerando state, nonce e code_verifier assinados em cookie temporário. */
  async startGoogleOAuth(): Promise<StartGoogleOAuthOutput> {
    if (!this.googleOAuthClient?.isConfigured() || typeof this.jwtProvider.signOAuthStateToken !== "function") {
      throw new AppError({
        status: 503,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Login com Google não está configurado neste ambiente.",
      });
    }

    const state = randomBytes(32).toString("hex");
    const nonce = randomBytes(32).toString("hex");
    const codeVerifier = randomBytes(32).toString("base64url");
    const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
    const stateToken = await this.jwtProvider.signOAuthStateToken({
      state,
      codeVerifier,
      nonce,
    });
    const authorizationUrl = this.googleOAuthClient.buildAuthorizationUrl({
      state,
      nonce,
      codeChallenge,
    });

    return { authorizationUrl, stateToken };
  }

  /** Conclui o callback OAuth 2.0 do Google validando state, id_token, vínculo e políticas de acesso. */
  async handleGoogleOAuthCallback(
    input: GoogleOAuthCallbackInput,
  ): Promise<GoogleOAuthCallbackResult> {
    if (!this.googleOAuthClient?.isConfigured() || typeof this.jwtProvider.verifyOAuthStateToken !== "function") {
      return { outcome: "error", oauthError: "oauth_unavailable" };
    }

    if (typeof input.providerError === "string" && input.providerError.trim()) {
      return { outcome: "error", oauthError: "cancelled" };
    }

    if (
      typeof input.code !== "string" ||
      !input.code.trim() ||
      typeof input.state !== "string" ||
      !input.state.trim() ||
      typeof input.stateToken !== "string" ||
      !input.stateToken.trim()
    ) {
      return { outcome: "error", oauthError: "invalid_state" };
    }

    let verifiedState;
    try {
      verifiedState = await this.jwtProvider.verifyOAuthStateToken(input.stateToken);
    } catch {
      return { outcome: "error", oauthError: "invalid_state" };
    }

    if (!constantTimeTextEqual(input.state, verifiedState.state)) {
      return { outcome: "error", oauthError: "invalid_state" };
    }

    let profile;
    try {
      profile = await this.googleOAuthClient.exchangeCodeAndVerifyIdToken({
        code: input.code.trim(),
        codeVerifier: verifiedState.codeVerifier,
        expectedNonce: verifiedState.nonce,
      });
    } catch (error) {
      this.emailFlows?.logger.warn({
        event: "auth.oauth.failed",
        module: "auth",
        message: "Falha ao validar token de identidade do Google OAuth",
        context: { operation: "handleGoogleOAuthCallback" },
        error,
      });
      return { outcome: "error", oauthError: "oauth_failed" };
    }

    const existingLink = this.oauthAccountRepository
      ? await this.oauthAccountRepository.findByProviderAccount(
          OAuthProvider.GOOGLE,
          profile.providerAccountId,
        )
      : null;

    if (existingLink) {
      const ownerStatus =
        typeof this.userService.findAuthStatusById === "function"
          ? await this.userService.findAuthStatusById(existingLink.userId)
          : await this.userService.findAuthStatusByEmail(existingLink.email);
      if (!ownerStatus) {
        return { outcome: "error", oauthError: "oauth_failed" };
      }

      const restricted = mapInactiveUserOutcome(ownerStatus);
      if (restricted) return restricted;

      const session = await this.issueSessionForUser(ownerStatus.id, input.metadata);
      this.emailFlows?.logger.info({
        event: "auth.oauth.authenticated",
        module: "auth",
        message: "Sessão autenticada iniciada via vínculo Google OAuth",
        context: { operation: "handleGoogleOAuthCallback", userId: ownerStatus.id },
      });
      return { outcome: "authenticated", ...session };
    }

    const existingUserByEmail = await this.userService.findAuthStatusByEmail(profile.email);
    if (existingUserByEmail) {
      const restricted = mapInactiveUserOutcome(existingUserByEmail);
      if (restricted) return restricted;

      if (this.oauthAccountRepository) {
        await this.oauthAccountRepository.create({
          userId: existingUserByEmail.id,
          provider: OAuthProvider.GOOGLE,
          providerAccountId: profile.providerAccountId,
          email: profile.email,
        });
      }

      const session = await this.issueSessionForUser(existingUserByEmail.id, input.metadata);
      this.emailFlows?.logger.info({
        event: "auth.oauth.authenticated",
        module: "auth",
        message: "Conta vinculada por e-mail verificado e autenticada via Google OAuth",
        context: { operation: "handleGoogleOAuthCallback", userId: existingUserByEmail.id },
      });
      return { outcome: "authenticated", ...session };
    }

    try {
      await this.assertEmailAllowedForRegistration(profile.email);
    } catch (error) {
      if (
        error instanceof AppError &&
        error.status === 403 &&
        error.details &&
        typeof error.details === "object"
      ) {
        const reason = (error.details as { reason?: unknown }).reason;
        if (reason === "INVITE_ONLY" || reason === "INVITE_EXPIRED") {
          return { outcome: "invite_restricted", reason };
        }
      }
      throw error;
    }

    const onboardingToken = await this.jwtProvider.signOnboardingToken({
      email: profile.email,
      challengeId: randomUUID(),
      oauth: {
        provider: OAuthProvider.GOOGLE,
        providerAccountId: profile.providerAccountId,
        suggestedName: profile.name,
      },
    });

    this.emailFlows?.logger.info({
      event: "auth.oauth.onboarding",
      module: "auth",
      message: "Onboarding OAuth iniciado para novo usuário",
      context: { operation: "handleGoogleOAuthCallback" },
    });

    return {
      outcome: "onboarding",
      onboardingToken,
      email: profile.email,
    };
  }

  async issueSessionForUser(
    userId: string,
    metadata?: RequestMetadata,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const now = new Date();
    const sessionId = randomUUID();
    const tokenSubject = { userId, sessionId };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtProvider.signAccessToken(tokenSubject),
      this.jwtProvider.signRefreshToken(tokenSubject),
    ]);
    const refreshTokenHash = await this.tokenHasher.hash(refreshToken);
    if (typeof refreshTokenHash !== "string" || !refreshTokenHash.trim()) {
      throw new TypeError("O hash do refresh token é obrigatório.");
    }

    const snapshot = metadata ? snapshotMetadata(metadata) : null;
    const session = new RefreshToken({
      id: sessionId,
      userId,
      tokenHash: refreshTokenHash,
      issuedAt: now,
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
      lastUsedAt: null,
      revokedAt: null,
      userAgent: snapshot?.userAgent ?? null,
      ipAddress: snapshot?.ipAddress ?? null,
      revokeReason: null,
      createdAt: now,
      updatedAt: now,
    });
    if (!await this.createSessionIfAccountActive(session)) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Sua conta está inativa. Reative-a para continuar.",
      });
    }

    return { accessToken, refreshToken };
  }

  async logout(input: LogoutSessionInput): Promise<void> {
    const sessionId = input?.sessionId;
    if (typeof sessionId !== "string" || !sessionId.trim()) return;

    const revokedAt = new Date();
    await this.refreshTokenRepository.revoke(
      sessionId,
      revokedAt,
      RefreshTokenRevokeReason.LOGOUT,
    );
  }

  async refresh(input: RefreshSessionInput): Promise<RefreshSessionOutput> {
    if (typeof input?.refreshToken !== "string" || !input.refreshToken.trim()) {
      throw unauthorized();
    }

    const verified = await this.jwtProvider.verifyRefreshToken(input.refreshToken);
    if (verified.type !== "refresh") throw unauthorized();

    const now = new Date();
    const session = await this.refreshTokenRepository.findActiveById(verified.sessionId, now);
    if (!session || session.userId !== verified.userId
      || !await this.tokenHasher.matches(input.refreshToken, session.tokenHash)) {
      throw unauthorized();
    }

    const user = await this.userService.findActiveUserById(verified.userId);
    if (!user || user.status !== "ACTIVE") throw unauthorized();

    const accessToken = await this.jwtProvider.signAccessToken({
      userId: verified.userId,
      sessionId: verified.sessionId,
    });
    await this.refreshTokenRepository.registerUse(session.id, now);

    return { accessToken };
  }

  async requestMfa(input: RequestMfaInput): Promise<RequestMfaOutput> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existingUser = await this.userService.findAuthStatusByEmail(normalizedEmail);
    if (existingUser) {
      if (existingUser.status !== UserStatus.ACTIVE) {
        if (existingUser.deactivatedByType === UserDeactivationSource.ADMIN) {
          throw new AppError({
            status: 403,
            code: ErrorCode.FORBIDDEN,
            message: "Sua conta foi suspensa pela administração. Entre em contato com o suporte.",
            details: {
              reason: "ACCOUNT_SUSPENDED_BY_ADMIN",
              inactivatedAt: existingUser.inactivatedAt ? existingUser.inactivatedAt.toISOString() : null,
            },
          });
        }
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Sua conta está inativa. Reative-a para continuar.",
        });
      }
      const previousChallenge = input.challengeId
        ? await this.challengeRepository.findById(input.challengeId)
        : null;
      const canResendForRegisteredUser = Boolean(
        previousChallenge
        && previousChallenge.purpose === ChallengePurpose.EMAIL_VERIFICATION
        && previousChallenge.subjectType === ChallengeSubjectType.EMAIL
        && previousChallenge.targetEmail === normalizedEmail
        && previousChallenge.consumedAt === null
        && previousChallenge.metadata.issued.passwordVerified === true,
      );
      if (!canResendForRegisteredUser) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Informe sua senha antes de solicitar o código de verificação.",
        });
      }
      return this.issueEmailMfaChallenge(normalizedEmail, input.metadata, true);
    }

    await this.assertEmailAllowedForRegistration(normalizedEmail);

    return this.issueEmailMfaChallenge(normalizedEmail, input.metadata, false);
  }

  private async issueEmailMfaChallenge(
    normalizedEmail: string,
    rawMetadata: RequestMetadata,
    passwordVerified: boolean,
  ): Promise<RequestMfaOutput> {
    const dependencies = this.requireEmailFlows();
    const policy = CHALLENGE_FLOW_POLICIES[ChallengePurpose.EMAIL_VERIFICATION];
    const now = new Date();
    const metadata = snapshotMetadata(rawMetadata);
    const issuedMetadata = passwordVerified ? { ...metadata, passwordVerified: true } : metadata;
    const challengeId = randomUUID();
    const code = generateNumericOtp(MFA_CODE_LENGTH);
    const secretHash = await this.tokenHasher.hash(`${challengeId}:${code}`);
    const expiresAt = new Date(now.getTime() + policy.codeTtlMs);
    const rateLimitWindowMs = policy.rateLimitWindowMs!;
    const resendCooldownMs = policy.resendCooldownMs!;
    const maxRequestsInWindow = policy.maxRequestsInWindow!;

    const nextAttemptAt = await this.prisma.$transaction(async (transaction) => {
      // Serializa solicitações concorrentes para o mesmo e-mail garantindo a contagem da janela.
      await transaction.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtext(${`email_mfa:${normalizedEmail}`}))
      `;
      const challenges = new PrismaChallengeRepository(transaction);
      const latest = await challenges.findLatestByPurposeAndEmail(
        ChallengePurpose.EMAIL_VERIFICATION,
        normalizedEmail,
      );
      if (latest && !latest.isResendAllowedAt(now)) {
        throw mfaRateLimitExceeded("Aguarde antes de solicitar um novo código de verificação.", latest.nextAttemptAt);
      }

      const windowStart = new Date(now.getTime() - rateLimitWindowMs);
      const recentCount = await challenges.countByPurposeAndEmailSince(
        ChallengePurpose.EMAIL_VERIFICATION,
        normalizedEmail,
        windowStart,
      );
      if (recentCount >= maxRequestsInWindow) {
        throw mfaRateLimitExceeded("Limite de solicitações de código atingido. Tente novamente em alguns minutos.", null);
      }

      const calculatedNextAttemptAt = new Date(
        now.getTime() + (recentCount + 1 >= maxRequestsInWindow ? rateLimitWindowMs : resendCooldownMs),
      );

      await challenges.invalidateOpenByPurposeAndEmail(
        ChallengePurpose.EMAIL_VERIFICATION,
        normalizedEmail,
        now,
      );

      const challenge = new Challenge({
        id: challengeId,
        purpose: ChallengePurpose.EMAIL_VERIFICATION,
        subjectType: ChallengeSubjectType.EMAIL,
        subjectId: null,
        targetEmail: normalizedEmail,
        secretHash,
        status: ChallengeStatus.REQUESTED,
        attempts: 0,
        maxAttempts: policy.maxAttempts,
        nextAttemptAt: calculatedNextAttemptAt,
        metadata: { issued: issuedMetadata, consumed: null },
        expiresAt,
        consumedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      await challenges.save(challenge);
      return calculatedNextAttemptAt;
    });

    try {
      await dependencies.emailProvider.sendMfaCode({
        email: normalizedEmail,
        code,
        expiresInMinutes: Math.max(1, Math.round(policy.codeTtlMs / 60_000)),
      });
      dependencies.logger.info({
        event: "auth.mfa.requested",
        module: "auth",
        message: "Código MFA enviado por e-mail",
        context: { operation: "requestMfa", challengeId },
      });
    } catch (error) {
      dependencies.logger.warn({
        event: "auth.mfa.email-failed",
        module: "auth",
        message: "O serviço de e-mail não entregou o código MFA",
        context: { operation: "requestMfa", challengeId },
        error,
      });
      try {
        await this.challengeRepository.markFailed(challengeId, new Date());
      } catch (markError) {
        dependencies.logger.error({
          event: "auth.mfa.email-failed",
          module: "auth",
          message: "Falha ao registrar erro no envio do código MFA",
          context: { operation: "requestMfa", challengeId },
          error: markError,
        });
      }
      if (error instanceof AppError) throw error;
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Não foi possível enviar o código de verificação.",
        cause: error,
      });
    }

    return {
      sent: true,
      challengeId,
      nextAttemptAt,
    };
  }

  async validateMfa(input: ValidateMfaInput): Promise<ValidateMfaOutput> {
    const now = new Date();
    const consumedRequestMetadata = snapshotMetadata(input.metadata);
    const challenge = await this.challengeRepository.findById(input.challengeId);
    if (!challenge || challenge.purpose !== ChallengePurpose.EMAIL_VERIFICATION
      || challenge.subjectType !== ChallengeSubjectType.EMAIL || !challenge.targetEmail
      || !challenge.isUsableAt(now)) {
      throw invalidMfaCode();
    }

    const secretMatches = await this.tokenHasher.matches(`${challenge.id}:${input.code}`, challenge.secretHash);
    if (!secretMatches) {
      await this.challengeRepository.registerInvalidAttemptForPurpose(
        challenge.id,
        ChallengePurpose.EMAIL_VERIFICATION,
        ChallengeSubjectType.EMAIL,
        challenge.maxAttempts,
        now,
      );
      throw invalidMfaCode();
    }

    const existingUser = await this.userService.findAuthStatusByEmail(challenge.targetEmail);
    if (existingUser && existingUser.status !== UserStatus.ACTIVE) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Sua conta está inativa. Reative-a para continuar.",
        details: {
          reason: "ACCOUNT_INACTIVE",
          inactivatedAt: existingUser.inactivatedAt ? existingUser.inactivatedAt.toISOString() : null,
        },
      });
    }

    if (existingUser) {
      if (challenge.metadata.issued.passwordVerified !== true) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Validação de senha obrigatória antes do MFA.",
        });
      }
      const sessionId = randomUUID();
      const tokenSubject = { userId: existingUser.id, sessionId };
      const [accessToken, refreshToken] = await Promise.all([
        this.jwtProvider.signAccessToken(tokenSubject),
        this.jwtProvider.signRefreshToken(tokenSubject),
      ]);
      const verifiedAccess = await this.jwtProvider.verifyAccessToken(accessToken);
      const tokenPayload: ChallengeTokenPayloadMetadata = {
        sub: verifiedAccess.userId,
        iss: verifiedAccess.issuer,
        jti: verifiedAccess.tokenId,
        iat: Math.floor(verifiedAccess.issuedAt.getTime() / 1000),
        exp: Math.floor(verifiedAccess.expiresAt.getTime() / 1000),
        type: "access",
        sid: verifiedAccess.sessionId,
      };
      const completed = await this.challengeRepository.completeIfUsableForPurpose(
        challenge.id,
        ChallengePurpose.EMAIL_VERIFICATION,
        ChallengeSubjectType.EMAIL,
        challenge.maxAttempts,
        {
          issued: challenge.metadata.issued,
          consumed: consumedRequestMetadata,
          tokenPayload,
        },
        now,
      );
      if (!completed) throw invalidMfaCode();

      const refreshTokenHash = await this.tokenHasher.hash(refreshToken);
      if (typeof refreshTokenHash !== "string" || !refreshTokenHash.trim()) {
        throw new TypeError("O hash do refresh token é obrigatório.");
      }

      const session = new RefreshToken({
        id: sessionId,
        userId: existingUser.id,
        tokenHash: refreshTokenHash,
        issuedAt: now,
        expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
        lastUsedAt: null,
        revokedAt: null,
        userAgent: consumedRequestMetadata.userAgent,
        ipAddress: consumedRequestMetadata.ipAddress,
        revokeReason: null,
        createdAt: now,
        updatedAt: now,
      });
      if (!await this.createSessionIfAccountActive(session)) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Sua conta está inativa. Reative-a para continuar.",
        });
      }

      this.emailFlows?.logger.info({
        event: "auth.mfa.validated",
        module: "auth",
        message: "Código MFA validado e sessão autenticada iniciada",
        context: { operation: "validateMfa", challengeId: challenge.id, userId: existingUser.id },
      });

      return {
        accessToken,
        refreshToken,
        isRegistered: true,
      };
    }

    await this.assertEmailAllowedForRegistration(challenge.targetEmail, now);

    const onboardingToken = await this.jwtProvider.signOnboardingToken({
      email: challenge.targetEmail,
      challengeId: challenge.id,
    });
    const verifiedOnboarding = await this.jwtProvider.verifyOnboardingToken(onboardingToken);
    const tokenPayload: ChallengeTokenPayloadMetadata = {
      sub: verifiedOnboarding.email,
      iss: verifiedOnboarding.issuer,
      jti: verifiedOnboarding.tokenId,
      iat: Math.floor(verifiedOnboarding.issuedAt.getTime() / 1000),
      exp: Math.floor(verifiedOnboarding.expiresAt.getTime() / 1000),
      type: "onboarding",
      cid: verifiedOnboarding.challengeId,
    };
    const completed = await this.challengeRepository.completeIfUsableForPurpose(
      challenge.id,
      ChallengePurpose.EMAIL_VERIFICATION,
      ChallengeSubjectType.EMAIL,
      challenge.maxAttempts,
      {
        issued: challenge.metadata.issued,
        consumed: consumedRequestMetadata,
        tokenPayload,
      },
      now,
    );
    if (!completed) throw invalidMfaCode();

    this.emailFlows?.logger.info({
      event: "auth.mfa.validated",
      module: "auth",
      message: "Código MFA validado para pré-cadastro",
      context: { operation: "validateMfa", challengeId: challenge.id },
    });

    return {
      accessToken: onboardingToken,
      isRegistered: false,
    };
  }

  private createSessionIfAccountActive(session: RefreshToken): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const [account] = await transaction.$queryRaw<Array<{ status: string }>>`
        SELECT status::text AS status
        FROM users
        WHERE id = ${session.userId}::uuid
        FOR UPDATE
      `;
      if (!account || account.status !== "ACTIVE") return false;

      await new PrismaRefreshTokenRepository(transaction).save(session);
      return true;
    });
  }

}

function unauthorized(): AppError {
  return new AppError({
    status: 401,
    code: ErrorCode.UNAUTHORIZED,
    message: "Token inválido ou expirado.",
  });
}

function invalidCredentials(): AppError {
  return new AppError({
    status: 401,
    code: ErrorCode.UNAUTHORIZED,
    message: "E-mail, nome de usuário ou senha inválidos.",
  });
}

function invalidResetToken(): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message: "Token de recuperação inválido ou expirado.",
  });
}

function samePasswordAsCurrent(): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message: "A nova senha não pode ser igual à senha atual.",
  });
}

function invalidAccountReactivationToken(): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message: "Link de reativação inválido ou expirado.",
  });
}

function invalidMfaCode(): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message: "Código de verificação inválido ou expirado.",
  });
}

function mfaRateLimitExceeded(message: string, nextAttemptAt: Date | null): AppError {
  return new AppError({
    status: 429,
    code: ErrorCode.RATE_LIMIT_EXCEEDED,
    message,
    ...(nextAttemptAt ? { details: { nextAttemptAt: nextAttemptAt.toISOString() } } : {}),
  });
}

function generateNumericOtp(digits: number): string {
  // Em ambientes que não são de produção (incluindo homologação), utiliza código fixo.
  if (process.env.NODE_ENV !== "production") {
    return "0".repeat(digits);
  }
  return String(randomInt(0, 10 ** digits)).padStart(digits, "0");
}

function snapshotMetadata(metadata: RequestMetadata): RequestMetadata {
  return {
    location: metadata.location === null ? null : { ...metadata.location },
    userAgent: metadata.userAgent,
    ipAddress: metadata.ipAddress,
    deviceId: metadata.deviceId,
  };
}

function constantTimeTextEqual(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, "utf8");
  const rightBuf = Buffer.from(right, "utf8");
  if (leftBuf.length !== rightBuf.length) {
    return false;
  }
  return timingSafeEqual(leftBuf, rightBuf);
}

function mapInactiveUserOutcome(user: {
  status: UserStatus;
  email: string;
  inactivatedAt: Date | null;
  deactivatedByType: UserDeactivationSource | null;
}):
  | { outcome: "suspended" }
  | { outcome: "inactive"; email: string; inactivatedAt: string | null }
  | null {
  if (user.status === UserStatus.ACTIVE) {
    return null;
  }
  if (user.deactivatedByType === UserDeactivationSource.ADMIN) {
    return { outcome: "suspended" };
  }
  return {
    outcome: "inactive",
    email: user.email,
    inactivatedAt: user.inactivatedAt ? user.inactivatedAt.toISOString() : null,
  };
}
