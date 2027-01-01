import { NextResponse, type NextRequest } from "next/server";

/**
 * Rotas públicas acessíveis sem autenticação (inclusive ao abrir links de recuperação de senha).
 */
export const PUBLIC_ROUTES: readonly string[] = [
  "/forgot-password",
  "/reset-password",
  "/reactivate-account",
  "/terms",
  "/privacy",
  "/offline",
  "/pwa-loading.html",
  "/google064e67978abdb7fd.html",
];

const AUTH_ENTRY_ROUTES = new Set(["/login", "/login/mfa", "/register"]);

const AUTH_COOKIE_NAMES = {
  access: "__Secure-mc_access",
  refresh: "__Secure-mc_refresh",
  onboarding: "__Secure-mc_onboarding",
  csrf: "__Secure-mc_csrf",
} as const;

type UserAuthState =
  | { kind: "authenticated"; role: string | null; setCookies: string[] }
  | { kind: "onboarding"; email: string; setCookies: string[]; clearSessionCookies?: boolean }
  | { kind: "anonymous"; setCookies: string[]; clearSessionCookies?: boolean };

function getBackendBaseUrl(): string {
  return (
    process.env.BACKEND_INTERNAL_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
}

/**
 * Resolve a origem pública da requisição respeitando proxies reversos (ex.: Render),
 * onde `request.nextUrl.origin` pode refletir o host/protocolo interno do container.
 */
function resolvePublicOrigin(request: NextRequest): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (host) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    const protocol =
      forwardedProto || request.nextUrl.protocol.replace(/:$/, "") || "https";
    return `${protocol}://${host}`;
  }
  return request.nextUrl.origin;
}

function isRouteMatch(pathname: string, routes: readonly string[]): boolean {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Decodifica o payload base64url do JWT apenas para checar se o `exp` ainda tem folga.
 * Não substitui validação criptográfica (sempre executada no backend em toda chamada de API
 * e em carregamentos completos de documento).
 */
function hasNonExpiringAccessJwt(token: string, minRemainingSeconds = 30): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
      return false;
    }
    return payload.exp * 1000 > Date.now() + minRemainingSeconds * 1000;
  } catch {
    return false;
  }
}

function readSetCookies(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof withGetSetCookie.getSetCookie === "function") {
    return withGetSetCookie.getSetCookie();
  }
  const combined = headers.get("set-cookie");
  return combined ? [combined] : [];
}

function applyResponseCookies(
  response: NextResponse,
  setCookies: readonly string[],
  clearSessionCookies = false,
): NextResponse {
  if (clearSessionCookies) {
    const expiredOptions = {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "none" as const,
      maxAge: 0,
    };
    response.cookies.set(AUTH_COOKIE_NAMES.access, "", expiredOptions);
    response.cookies.set(AUTH_COOKIE_NAMES.refresh, "", expiredOptions);
  }
  for (const cookie of setCookies) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}

function stripCookieFromHeader(cookieHeader: string, name: string): string {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith(`${name}=`))
    .join("; ");
}

function mergeSetCookiesIntoCookieHeader(
  cookieHeader: string,
  setCookies: readonly string[],
): string {
  let merged = cookieHeader;
  for (const rawSetCookie of setCookies) {
    const firstSegment = rawSetCookie.split(";")[0]?.trim();
    if (!firstSegment) continue;
    const eqIndex = firstSegment.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = firstSegment.slice(0, eqIndex).trim();
    const cleaned = stripCookieFromHeader(merged, name);
    merged = cleaned ? `${cleaned}; ${firstSegment}` : firstSegment;
  }
  return merged;
}

async function fetchAuthMeRole(
  backendUrl: string,
  cookieHeader: string,
): Promise<{ ok: true; role: string | null } | { ok: false; status: number }> {
  const meResponse = await fetch(`${backendUrl}/api/v1/auth/me`, {
    method: "GET",
    headers: { cookie: cookieHeader },
    cache: "no-store",
  });
  if (!meResponse.ok) {
    return { ok: false, status: meResponse.status };
  }
  try {
    const payload = (await meResponse.json()) as { data?: { role?: unknown } };
    const role = typeof payload.data?.role === "string" ? payload.data.role : null;
    return { ok: true, role };
  } catch {
    return { ok: true, role: null };
  }
}

type RefreshAttemptResult =
  | { status: "ok"; setCookies: string[] }
  | { status: "rejected" }
  | { status: "unreachable" };

async function tryRefreshSession(
  backendUrl: string,
  origin: string,
  rawCookieHeader: string,
  existingCsrfToken: string | undefined,
): Promise<RefreshAttemptResult> {
  try {
    let csrfToken = existingCsrfToken?.trim();
    let cookieHeader = rawCookieHeader;
    const accumulatedCookies: string[] = [];

    if (!csrfToken) {
      const csrfResponse = await fetch(`${backendUrl}/api/v1/auth/csrf`, {
        method: "GET",
        headers: { origin },
        cache: "no-store",
      });
      if (!csrfResponse.ok) return { status: "unreachable" };

      const csrfPayload = (await csrfResponse.json()) as {
        data?: { token?: string };
      };
      csrfToken = csrfPayload.data?.token?.trim();
      if (!csrfToken) return { status: "unreachable" };

      const csrfSetCookies = readSetCookies(csrfResponse.headers);
      accumulatedCookies.push(...csrfSetCookies);
      const cleanedHeader = stripCookieFromHeader(
        cookieHeader,
        AUTH_COOKIE_NAMES.csrf,
      );
      const csrfPair = `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`;
      cookieHeader = cleanedHeader ? `${cleanedHeader}; ${csrfPair}` : csrfPair;
    }

    const refreshResponse = await fetch(`${backendUrl}/api/v1/auth/refresh`, {
      method: "POST",
      headers: {
        origin,
        cookie: cookieHeader,
        "x-csrf-token": csrfToken,
      },
      cache: "no-store",
    });

    if (!refreshResponse.ok) {
      return refreshResponse.status === 401 || refreshResponse.status === 403
        ? { status: "rejected" }
        : { status: "unreachable" };
    }
    return {
      status: "ok",
      setCookies: [...accumulatedCookies, ...readSetCookies(refreshResponse.headers)],
    };
  } catch {
    return { status: "unreachable" };
  }
}

async function resolveUserAuthState(
  request: NextRequest,
  requireRoleCheck: boolean,
): Promise<UserAuthState> {
  const accessCookie = request.cookies.get(AUTH_COOKIE_NAMES.access)?.value;
  const refreshCookie = request.cookies.get(AUTH_COOKIE_NAMES.refresh)?.value;
  const onboardingCookie = request.cookies.get(
    AUTH_COOKIE_NAMES.onboarding,
  )?.value;
  const csrfCookie = request.cookies.get(AUTH_COOKIE_NAMES.csrf)?.value;

  if (!accessCookie && !refreshCookie && !onboardingCookie) {
    return { kind: "anonymous", setCookies: [] };
  }

  const backendUrl = getBackendBaseUrl();
  const rawCookieHeader = request.headers.get("cookie") ?? "";
  let sessionRejectedByBackend = false;

  if (accessCookie) {
    try {
      const meResult = await fetchAuthMeRole(backendUrl, rawCookieHeader);
      if (meResult.ok) {
        return { kind: "authenticated", role: meResult.role, setCookies: [] };
      }
      if (meResult.status === 401 || meResult.status === 403) {
        sessionRejectedByBackend = true;
      }
    } catch {
      // Continua para tentar refresh ou onboarding caso a checagem falhe.
    }
  }

  if (refreshCookie) {
    const refreshResult = await tryRefreshSession(
      backendUrl,
      resolvePublicOrigin(request),
      rawCookieHeader,
      csrfCookie,
    );
    if (refreshResult.status === "ok") {
      let role: string | null = null;
      if (requireRoleCheck) {
        try {
          const updatedCookieHeader = mergeSetCookiesIntoCookieHeader(
            rawCookieHeader,
            refreshResult.setCookies,
          );
          const meResult = await fetchAuthMeRole(backendUrl, updatedCookieHeader);
          if (meResult.ok) {
            role = meResult.role;
          }
        } catch {
          role = null;
        }
      }
      return { kind: "authenticated", role, setCookies: refreshResult.setCookies };
    }
    sessionRejectedByBackend = refreshResult.status === "rejected";
  }

  const clearStaleSession = sessionRejectedByBackend;

  if (onboardingCookie) {
    try {
      const onboardingResponse = await fetch(
        `${backendUrl}/api/v1/auth/onboarding`,
        {
          method: "GET",
          headers: { cookie: rawCookieHeader },
          cache: "no-store",
        },
      );
      const setCookies = readSetCookies(onboardingResponse.headers);
      if (onboardingResponse.ok) {
        const payload = (await onboardingResponse.json()) as {
          data?: { active?: boolean; email?: string };
        };
        if (payload.data?.active && payload.data.email) {
          return {
            kind: "onboarding",
            email: payload.data.email,
            setCookies,
            clearSessionCookies: clearStaleSession,
          };
        }
      }
      return {
        kind: "anonymous",
        setCookies,
        clearSessionCookies: clearStaleSession,
      };
    } catch {
      return {
        kind: "anonymous",
        setCookies: [],
        clearSessionCookies: clearStaleSession,
      };
    }
  }

  return {
    kind: "anonymous",
    setCookies: [],
    clearSessionCookies: clearStaleSession,
  };
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const publicOrigin = resolvePublicOrigin(request);

  // Encaminha chamadas da API na mesma origem garantindo Origin público em GET same-origin (ex.: /auth/csrf).
  if (pathname.startsWith("/api/v1/")) {
    const requestHeaders = new Headers(request.headers);
    const secFetchSite = request.headers.get("sec-fetch-site");
    const referer = request.headers.get("referer");
    const isSameOriginRequest =
      secFetchSite === "same-origin" ||
      (!secFetchSite &&
        Boolean(
          referer?.startsWith(`${publicOrigin}/`) ||
            referer?.startsWith(`${request.nextUrl.origin}/`),
        ));
    if (!requestHeaders.has("origin") && isSameOriginRequest) {
      requestHeaders.set("origin", publicOrigin);
    }
    requestHeaders.delete("host");
    const destination = new URL(`${pathname}${search}`, getBackendBaseUrl());
    return NextResponse.rewrite(destination, {
      request: { headers: requestHeaders },
    });
  }

  if (isRouteMatch(pathname, PUBLIC_ROUTES)) {
    return NextResponse.next();
  }

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  // Evita chamadas redundantes a GET /api/v1/auth/me em prefetches de <Link> e navegações
  // client-side RSC quando já há access token com margem de validade; carregamentos de
  // documento, rotas de auth, rotas /admin/* e tokens ausentes/expirando continuam validando no backend.
  if (!AUTH_ENTRY_ROUTES.has(pathname) && !isAdminRoute) {
    const isPrefetch =
      request.headers.get("next-router-prefetch") === "1" ||
      request.headers.get("purpose") === "prefetch";
    const isRscNavigation = request.headers.get("rsc") === "1";
    const accessCookie = request.cookies.get(AUTH_COOKIE_NAMES.access)?.value;

    if ((isPrefetch || isRscNavigation) && accessCookie && hasNonExpiringAccessJwt(accessCookie, 30)) {
      return NextResponse.next();
    }
  }

  const state = await resolveUserAuthState(request, isAdminRoute);

  if (state.kind === "authenticated") {
    if (AUTH_ENTRY_ROUTES.has(pathname)) {
      return applyResponseCookies(
        NextResponse.redirect(new URL("/", publicOrigin)),
        state.setCookies,
      );
    }
    if (isAdminRoute && state.role !== "ADMIN") {
      return applyResponseCookies(
        NextResponse.redirect(new URL("/", publicOrigin)),
        state.setCookies,
      );
    }
    if (state.setCookies.length > 0) {
      // Encaminha os cookies recém-renovados aos Server Components da mesma requisição.
      const requestHeaders = new Headers(request.headers);
      const mergedCookies = mergeSetCookiesIntoCookieHeader(
        request.headers.get("cookie") ?? "",
        state.setCookies,
      );
      if (mergedCookies) {
        requestHeaders.set("cookie", mergedCookies);
      }
      return applyResponseCookies(
        NextResponse.next({ request: { headers: requestHeaders } }),
        state.setCookies,
      );
    }
    return applyResponseCookies(NextResponse.next(), state.setCookies);
  }

  if (state.kind === "onboarding") {
    if (pathname === "/register") {
      return applyResponseCookies(
        NextResponse.next(),
        state.setCookies,
        state.clearSessionCookies,
      );
    }
    const registerUrl = new URL("/register", publicOrigin);
    registerUrl.searchParams.set("email", state.email);
    return applyResponseCookies(
      NextResponse.redirect(registerUrl),
      state.setCookies,
      state.clearSessionCookies,
    );
  }

  if (pathname === "/login" || pathname === "/login/mfa") {
    return applyResponseCookies(
      NextResponse.next(),
      state.setCookies,
      state.clearSessionCookies,
    );
  }

  return applyResponseCookies(
    NextResponse.redirect(new URL("/login", publicOrigin)),
    state.setCookies,
    state.clearSessionCookies,
  );
}

export const config = {
  matcher: [
    "/api/v1/:path*",
    "/((?!api/|_next/static|_next/image|favicon.ico|icon.png|logo.png|logo-white.png|manifest\\.webmanifest|sw\\.js|pwa-loading\\.html|google064e67978abdb7fd\\.html|apple-icon\\.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|webmanifest)$).*)",
  ],
};
