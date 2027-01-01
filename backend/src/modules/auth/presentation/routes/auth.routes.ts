import { Router, type Request } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { sendCreated, sendNoContent, sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { RegisterUserInput } from "../../../users/index.js";
import type { JwtProvider, TokenHasher } from "../../application/contracts/auth.contracts.js";
import type { RequestMetadata } from "../../domain/interfaces/auth.interfaces.js";
import { mapIdentifyEmailOutput, mapRequestMfaOutput, mapValidateMfaOutput } from "../../application/dto/mfa.dto.js";
import type { AuthService } from "../../application/services/auth.service.js";
import { createAuthenticationMiddleware } from "../middlewares/authentication.middleware.js";
import { createCsrfToken, createCsrfValidationMiddleware, createOriginValidationMiddleware } from "../middlewares/csrf.middleware.js";
import { createOAuthUserSchema, createUserSchema } from "../../../users/presentation/schemas/users.schemas.js";
import { OAuthProvider } from "../../domain/enums/auth.enums.js";
import {
  confirmAccountReactivationSchema,
  confirmPasswordResetSchema,
  createAccessInviteSchema,
  identifyEmailSchema,
  loginSchema,
  requestAccountReactivationSchema,
  requestMfaSchema,
  requestPasswordResetSchema,
  validateMfaSchema,
} from "../schemas/auth.schemas.js";
import {
  AUTH_COOKIE_NAMES,
  CSRF_COOKIE_OPTIONS,
  clearAuthenticationCookies,
  clearOAuthStateCookie,
  clearOnboardingCookie,
  setAuthenticationCookies,
  setOAuthStateCookie,
  setOnboardingCookie,
} from "../security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { IRefreshTokenRepository } from "../../domain/interfaces/refresh-tokens-repository.interface.js";


export function createAuthRouter(
  authService: AuthService,
  tokenHasher: TokenHasher,
  jwtProvider: JwtProvider,
  userService: UserService,
  refreshTokenRepository: IRefreshTokenRepository,
  allowedOrigins: string[],
  frontendUrl?: string,
): Router {
  const router = Router();
  const resolvedFrontendUrl =
    frontendUrl?.trim() ||
    (Array.isArray(allowedOrigins) ? allowedOrigins[0] : undefined) ||
    "http://localhost:3000";
  const origins = new Set(allowedOrigins);
  const validateOrigin = createOriginValidationMiddleware(origins);
  const validateCsrf = createCsrfValidationMiddleware(origins);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );

  router.get("/csrf", validateOrigin, (request, response) => {
    const token = createCsrfToken();
    response.cookie(AUTH_COOKIE_NAMES.csrf, token, CSRF_COOKIE_OPTIONS);
    response.setHeader("Cache-Control", "no-store, private");
    response.setHeader("Pragma", "no-cache");
    response.status(200).json({ data: { token } });
  });

  router.get("/access-policy", async (_request, response) => {
    const policy =
      typeof authService.getPublicAccessPolicy === "function"
        ? await authService.getPublicAccessPolicy()
        : { inviteOnlyEnabled: false };
    response.setHeader("Cache-Control", "no-store, private");
    response.setHeader("Pragma", "no-cache");
    sendSuccess(response, policy);
  });

  router.post("/register", validateCsrf, async (request, response) => {
    const onboardingToken = request.cookies?.[AUTH_COOKIE_NAMES.onboarding];
    let verifiedOnboarding: Awaited<ReturnType<JwtProvider["verifyOnboardingToken"]>> | null = null;
    if (typeof onboardingToken === "string" && onboardingToken.trim()) {
      try {
        const candidate = await jwtProvider.verifyOnboardingToken(onboardingToken);
        if (candidate.type === "onboarding") {
          verifiedOnboarding = candidate;
        }
      } catch {
        verifiedOnboarding = null;
      }
    }

    const rawEmail =
      request.body &&
      typeof request.body === "object" &&
      "email" in request.body &&
      typeof request.body.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const oauthContext =
      verifiedOnboarding?.oauth &&
      verifiedOnboarding.oauth.provider === OAuthProvider.GOOGLE &&
      rawEmail.length > 0 &&
      verifiedOnboarding.email === rawEmail
        ? {
            email: verifiedOnboarding.email,
            provider: verifiedOnboarding.oauth.provider,
            providerAccountId: verifiedOnboarding.oauth.providerAccountId,
          }
        : undefined;

    const parsed = oauthContext
      ? createOAuthUserSchema.safeParse(request.body)
      : createUserSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados de cadastro inválidos.", parsed.error);

    let user;
    try {
      user =
        typeof authService.registerWithInviteGuard === "function"
          ? await authService.registerWithInviteGuard(
              parsed.data as RegisterUserInput,
              oauthContext,
            )
          : await userService.registerUser(parsed.data as RegisterUserInput);
    } catch (error) {
      if (isAccountAccessRestrictedAppError(error)) {
        response.status(403).json({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: error.message,
          details: error.details,
        });
        return;
      }
      throw error;
    }

    // Emite sessão autenticada automaticamente quando o e-mail já foi verificado no onboarding.
    if (verifiedOnboarding && verifiedOnboarding.email === user.email) {
      const session = await authService.issueSessionForUser(
        user.id,
        buildRequestMetadata(undefined, request),
      );
      setAuthenticationCookies(response, session.accessToken, session.refreshToken);
      if (oauthContext) {
        response.cookie(AUTH_COOKIE_NAMES.csrf, createCsrfToken(), CSRF_COOKIE_OPTIONS);
      }
    }

    clearOnboardingCookie(response);
    sendCreated(response, user);
  });

  router.post("/identify", validateCsrf, async (request, response) => {
    const parsed = identifyEmailSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para identificação de e-mail inválidos.", parsed.error);
    try {
      const result = await authService.identifyEmail({
        email: parsed.data.email,
        metadata: buildRequestMetadata(parsed.data.metadata, request),
      });
      sendSuccess(response, mapIdentifyEmailOutput(result));
    } catch (error) {
      if (isAccountAccessRestrictedAppError(error)) {
        // Expõe motivo de restrição de acesso em qualquer ambiente sem relaxar o tratamento global de erros.
        response.status(403).json({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: error.message,
          details: error.details,
        });
        return;
      }
      throw error;
    }
  });

  router.post("/login", validateCsrf, async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados de login inválidos.", parsed.error);
    const result = await authService.login({
      identifier: parsed.data.identifier,
      password: parsed.data.password,
      metadata: buildRequestMetadata(parsed.data.metadata, request),
    });
    sendSuccess(response, mapRequestMfaOutput(result));
  });

  router.post("/refresh", validateCsrf, async (request, response) => {
    const refreshToken = request.cookies?.[AUTH_COOKIE_NAMES.refresh];
    if (typeof refreshToken !== "string" || !refreshToken) {
      throw new AppError({ status: 401, code: ErrorCode.UNAUTHORIZED, message: "Token inválido ou expirado." });
    }
    const result = await authService.refresh({ refreshToken });
    setAuthenticationCookies(response, result.accessToken);
    sendNoContent(response);
  });

  router.post("/logout", validateCsrf, async (request, response) => {
    const sessionId = await resolveLogoutSessionId(request, tokenHasher);
    await authService.logout({ sessionId });
    clearAuthenticationCookies(response);
    sendNoContent(response);
  });

  router.post("/password-reset", validateCsrf, async (request, response) => {
    const parsed = requestPasswordResetSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para recuperação de senha inválidos.", parsed.error);
    await authService.requestPasswordReset({
      email: parsed.data.email,
      metadata: buildRequestMetadata(parsed.data.metadata, request),
    });
    response.status(202).json({ data: { message: "Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha." } });
  });

  router.post("/password-reset/confirm", validateCsrf, async (request, response) => {
    const parsed = confirmPasswordResetSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para redefinição de senha inválidos.", parsed.error);
    await authService.confirmPasswordReset({
      token: parsed.data.token,
      password: parsed.data.password,
      passwordConfirmation: parsed.data.passwordConfirmation,
      metadata: buildRequestMetadata(parsed.data.metadata, request),
    });
    sendNoContent(response);
  });

  router.post("/account-reactivation", validateCsrf, async (request, response) => {
    const parsed = requestAccountReactivationSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para solicitação de reativação inválidos.", parsed.error);
    await authService.requestAccountReactivation({
      email: parsed.data.email,
      metadata: buildRequestMetadata(parsed.data.metadata, request),
    });
    response.status(202).json({ data: { message: "Se houver uma conta inativa associada ao e-mail, você receberá um link para reativá-la." } });
  });

  router.post("/account-reactivation/confirm", validateCsrf, async (request, response) => {
    const parsed = confirmAccountReactivationSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para confirmação de reativação inválidos.", parsed.error);
    await authService.confirmAccountReactivation({
      token: parsed.data.token,
      metadata: buildRequestMetadata(parsed.data.metadata, request),
    });
    sendNoContent(response);
  });

  router.get("/me", authenticate, (request, response) => {
    const context = request.auth;
    if (!context) throw new AppError({ status: 401, code: ErrorCode.UNAUTHORIZED, message: "Autenticação obrigatória." });
    sendSuccess(response, { userId: context.userId, sessionId: context.sessionId, role: context.role });
  });

  router.get("/onboarding", async (request, response) => {
    const onboardingToken = request.cookies?.[AUTH_COOKIE_NAMES.onboarding];
    const result = await authService.getOnboardingStatus(
      typeof onboardingToken === "string" ? onboardingToken : undefined,
    );
    if (result.clearCookie) {
      clearOnboardingCookie(response);
    }
    response.setHeader("Cache-Control", "no-store, private");
    sendSuccess(
      response,
      result.active
        ? {
            active: true,
            email: result.email,
            ...(result.oauthProvider !== undefined
              ? {
                  oauthProvider: result.oauthProvider,
                  suggestedName: result.suggestedName ?? null,
                }
              : {}),
          }
        : { active: false },
    );
  });

  router.get("/oauth/google/start", async (_request, response) => {
    try {
      const { authorizationUrl, stateToken } = await authService.startGoogleOAuth();
      setOAuthStateCookie(response, stateToken);
      response.redirect(302, authorizationUrl);
    } catch {
      clearOAuthStateCookie(response);
      response.redirect(
        302,
        buildFrontendRedirectUrl(resolvedFrontendUrl, "/login", {
          oauthError: "oauth_unavailable",
        }),
      );
    }
  });

  router.get("/oauth/google/callback", async (request, response) => {
    clearOAuthStateCookie(response);
    const result = await authService.handleGoogleOAuthCallback({
      code: typeof request.query.code === "string" ? request.query.code : undefined,
      state: typeof request.query.state === "string" ? request.query.state : undefined,
      providerError:
        typeof request.query.error === "string" ? request.query.error : undefined,
      stateToken:
        typeof request.cookies?.[AUTH_COOKIE_NAMES.oauthState] === "string"
          ? request.cookies[AUTH_COOKIE_NAMES.oauthState]
          : undefined,
      metadata: buildRequestMetadata(undefined, request),
    });

    switch (result.outcome) {
      case "authenticated": {
        clearOnboardingCookie(response);
        setAuthenticationCookies(response, result.accessToken, result.refreshToken);
        response.cookie(AUTH_COOKIE_NAMES.csrf, createCsrfToken(), CSRF_COOKIE_OPTIONS);
        response.redirect(302, buildFrontendRedirectUrl(resolvedFrontendUrl, "/"));
        return;
      }
      case "onboarding": {
        setOnboardingCookie(response, result.onboardingToken);
        response.redirect(
          302,
          buildFrontendRedirectUrl(resolvedFrontendUrl, "/register", {
            email: result.email,
          }),
        );
        return;
      }
      case "inactive": {
        response.redirect(
          302,
          buildFrontendRedirectUrl(resolvedFrontendUrl, "/reactivate-account", {
            email: result.email,
            deactivatedAt: result.inactivatedAt,
          }),
        );
        return;
      }
      case "suspended": {
        response.redirect(
          302,
          buildFrontendRedirectUrl(resolvedFrontendUrl, "/login", {
            reason: "ACCOUNT_SUSPENDED_BY_ADMIN",
          }),
        );
        return;
      }
      case "invite_restricted": {
        response.redirect(
          302,
          buildFrontendRedirectUrl(resolvedFrontendUrl, "/login", {
            reason: result.reason,
          }),
        );
        return;
      }
      case "error": {
        response.redirect(
          302,
          buildFrontendRedirectUrl(resolvedFrontendUrl, "/login", {
            oauthError: result.oauthError,
          }),
        );
      }
    }
  });

  router.post("/request-mfa", validateCsrf, async (request, response) => {
    const parsed = requestMfaSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para solicitação de código MFA inválidos.", parsed.error);
    try {
      const result = await authService.requestMfa({
        email: parsed.data.email,
        ...(parsed.data.challengeId !== undefined ? { challengeId: parsed.data.challengeId } : {}),
        metadata: buildRequestMetadata(parsed.data.metadata, request),
      });
      sendSuccess(response, mapRequestMfaOutput(result));
    } catch (error) {
      if (isAccountAccessRestrictedAppError(error)) {
        response.status(403).json({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: error.message,
          details: error.details,
        });
        return;
      }
      throw error;
    }
  });

  router.post("/validate-mfa", validateCsrf, async (request, response) => {
    const parsed = validateMfaSchema.safeParse(request.body);
    if (!parsed.success) throw validationError("Dados para validação do código MFA inválidos.", parsed.error);
    try {
      const result = await authService.validateMfa({
        challengeId: parsed.data.challengeId,
        code: parsed.data.code,
        metadata: buildRequestMetadata(parsed.data.metadata, request),
      });
      if (result.isRegistered) {
        clearOnboardingCookie(response);
        setAuthenticationCookies(response, result.accessToken, result.refreshToken);
      } else {
        setOnboardingCookie(response, result.accessToken);
      }
      sendSuccess(response, mapValidateMfaOutput(result));
    } catch (error) {
      if (isAccountAccessRestrictedAppError(error)) {
        response.status(403).json({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: error.message,
          details: error.details,
        });
        return;
      }
      throw error;
    }
  });

  router.post("/invites", authenticate, validateCsrf, async (request, response) => {
    const context = request.auth;
    if (!context) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Autenticação obrigatória.",
      });
    }
    const parsed = createAccessInviteSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados de envio de convite inválidos.", parsed.error);
    }
    const invite = await authService.sendAccessInvite({
      actorUserId: context.userId,
      email: parsed.data.email,
    });
    sendCreated(response, invite);
  });

  
async function resolveLogoutSessionId(
  request: Request,
  tokenHasher: TokenHasher,
): Promise<string | null> {
  const now = new Date()
  const accessToken = request.cookies?.[AUTH_COOKIE_NAMES.access];
  if (typeof accessToken === "string" && accessToken) {
    let accessClaims;
    try {
      accessClaims = await jwtProvider.verifyAccessToken(accessToken);
    } catch {
      accessClaims = null;
    }
    if (accessClaims?.type === "access") {
      const session = await refreshTokenRepository.findActiveById(
        accessClaims.sessionId,
        now,
      );
      if (session?.userId === accessClaims.userId) return session.id;
    }
  }

  const refreshToken = request.cookies?.[AUTH_COOKIE_NAMES.refresh];
  if (typeof refreshToken !== "string" || !refreshToken) return null;
  let refreshClaims;
  try {
    refreshClaims = await jwtProvider.verifyRefreshToken(refreshToken);
  } catch {
    return null;
  }
  if (refreshClaims.type !== "refresh") return null;
  const session = await refreshTokenRepository.findActiveById(
    refreshClaims.sessionId,
    now,
  );
  if (!session || session.userId !== refreshClaims.userId
    || !await tokenHasher.matches(refreshToken, session.tokenHash)) return null;
  return session.id;
}

  return router;
}

function buildRequestMetadata(
  input: { location?: { latitude: number; longitude: number } | null | undefined; deviceId?: string | null | undefined } | undefined,
  request: Request,
): RequestMetadata {
  return {
    location: input?.location ?? null,
    deviceId: input?.deviceId ?? null,
    userAgent: request.get("user-agent") ?? null,
    ipAddress: request.ip ?? null,
  };
}

function validationError(message: string, cause: unknown): AppError {
  return new AppError({ status: 400, code: ErrorCode.VALIDATION_ERROR, message, cause });
}

function isAccountAccessRestrictedAppError(error: unknown): error is AppError {
  if (!(error instanceof AppError)) return false;
  if (error.status !== 403 || error.code !== ErrorCode.FORBIDDEN) return false;
  if (!error.details || typeof error.details !== "object") return false;
  const reason = (error.details as { reason?: unknown }).reason;
  return (
    reason === "ACCOUNT_INACTIVE" ||
    reason === "ACCOUNT_SUSPENDED_BY_ADMIN" ||
    reason === "INVITE_ONLY" ||
    reason === "INVITE_EXPIRED"
  );
}

function buildFrontendRedirectUrl(
  baseFrontendUrl: string,
  pathname: string,
  query?: Record<string, string | null | undefined>,
): string {
  const url = new URL(pathname, baseFrontendUrl);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string" && value.length > 0) {
        url.searchParams.set(key, value);
      }
    }
  }
  return url.toString();
}
