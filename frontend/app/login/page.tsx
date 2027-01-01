import type { Metadata } from "next";

import { SmokeLogin } from "@/components/ui/smoke-login";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Entrar | Minha Carteira",
  description: "Acesse sua conta do Minha Carteira.",
};

type LoginPageProps = {
  searchParams?: Promise<{
    email?: string | string[];
    oauthError?: string | string[];
    reason?: string | string[];
  }>;
};

function readSingleParam(value?: string | string[]): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw.trim() : "";
}

function getBackendBaseUrl(): string {
  return (
    process.env.BACKEND_INTERNAL_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
}

async function fetchInitialInviteOnlyEnabled(): Promise<boolean | null> {
  try {
    const response = await fetch(
      `${getBackendBaseUrl()}/api/v1/auth/access-policy`,
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      data?: { inviteOnlyEnabled?: unknown };
    };
    return typeof body?.data?.inviteOnlyEnabled === "boolean"
      ? body.data.inviteOnlyEnabled
      : null;
  } catch {
    return null;
  }
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [resolvedParams, initialInviteOnlyEnabled] = await Promise.all([
    searchParams ? searchParams : Promise.resolve(undefined),
    fetchInitialInviteOnlyEnabled(),
  ]);
  const initialEmail = readSingleParam(resolvedParams?.email).slice(0, 255);
  const initialOAuthError = readSingleParam(resolvedParams?.oauthError).slice(0, 80);
  const initialRestrictionReason = readSingleParam(resolvedParams?.reason).slice(0, 80);

  return (
    <SmokeLogin
      defaultTheme="light"
      initialEmail={initialEmail}
      initialOAuthError={initialOAuthError}
      initialRestrictionReason={initialRestrictionReason}
      initialInviteOnlyEnabled={initialInviteOnlyEnabled}
    />
  );
}
