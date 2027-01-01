import type { CookieOptions, Response } from "express";
import {
  ACCESS_TOKEN_TTL_MS,
  OAUTH_STATE_TOKEN_TTL_MS,
  ONBOARDING_TOKEN_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
} from "../../domain/constants/auth.constants.js";

export const AUTH_COOKIE_NAMES = {
  access: "__Secure-mc_access",
  refresh: "__Secure-mc_refresh",
  onboarding: "__Secure-mc_onboarding",
  csrf: "__Secure-mc_csrf",
  oauthState: "__Secure-mc_oauth_state",
} as const;

export const AUTH_COOKIE_PATHS = {
  access: "/",
  refresh: "/",
  onboarding: "/",
  csrf: "/",
  oauthState: "/api/v1/auth/oauth",
} as const;

const sharedCookieOptions: Pick<CookieOptions, "httpOnly" | "secure" | "sameSite"> = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
};

export const ACCESS_COOKIE_OPTIONS: CookieOptions = {
  ...sharedCookieOptions,
  path: AUTH_COOKIE_PATHS.access,
  maxAge: ACCESS_TOKEN_TTL_MS,
};

export const REFRESH_COOKIE_OPTIONS: CookieOptions = {
  ...sharedCookieOptions,
  path: AUTH_COOKIE_PATHS.refresh,
  maxAge: REFRESH_TOKEN_TTL_MS,
};

export const ONBOARDING_COOKIE_OPTIONS: CookieOptions = {
  ...sharedCookieOptions,
  path: AUTH_COOKIE_PATHS.onboarding,
  maxAge: ONBOARDING_TOKEN_TTL_MS,
};

export const CSRF_COOKIE_OPTIONS: CookieOptions = {
  ...sharedCookieOptions,
  path: AUTH_COOKIE_PATHS.csrf,
};

export const OAUTH_STATE_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: AUTH_COOKIE_PATHS.oauthState,
  maxAge: OAUTH_STATE_TOKEN_TTL_MS,
};

export function setAuthenticationCookies(response: Response, accessToken: string, refreshToken?: string): void {
  response.cookie(AUTH_COOKIE_NAMES.access, accessToken, ACCESS_COOKIE_OPTIONS);
  if (refreshToken !== undefined) response.cookie(AUTH_COOKIE_NAMES.refresh, refreshToken, REFRESH_COOKIE_OPTIONS);
}

export function setOAuthStateCookie(response: Response, stateToken: string): void {
  response.cookie(AUTH_COOKIE_NAMES.oauthState, stateToken, OAUTH_STATE_COOKIE_OPTIONS);
}

export function clearOAuthStateCookie(response: Response): void {
  response.clearCookie(AUTH_COOKIE_NAMES.oauthState, OAUTH_STATE_COOKIE_OPTIONS);
}

export function setOnboardingCookie(response: Response, onboardingToken: string): void {
  response.cookie(AUTH_COOKIE_NAMES.onboarding, onboardingToken, ONBOARDING_COOKIE_OPTIONS);
}

export function clearOnboardingCookie(response: Response): void {
  response.clearCookie(AUTH_COOKIE_NAMES.onboarding, ONBOARDING_COOKIE_OPTIONS);
}

export function clearAuthenticationCookies(response: Response): void {
  response.clearCookie(AUTH_COOKIE_NAMES.access, ACCESS_COOKIE_OPTIONS);
  response.clearCookie(AUTH_COOKIE_NAMES.refresh, REFRESH_COOKIE_OPTIONS);
  response.clearCookie(AUTH_COOKIE_NAMES.onboarding, ONBOARDING_COOKIE_OPTIONS);
  response.clearCookie(AUTH_COOKIE_NAMES.csrf, CSRF_COOKIE_OPTIONS);
  response.clearCookie(AUTH_COOKIE_NAMES.oauthState, OAUTH_STATE_COOKIE_OPTIONS);
}
