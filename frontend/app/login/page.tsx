import type { Metadata } from "next";

import { SmokeLogin } from "@/components/ui/smoke-login";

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

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const initialEmail = readSingleParam(resolvedParams?.email).slice(0, 255);
  const initialOAuthError = readSingleParam(resolvedParams?.oauthError).slice(0, 80);
  const initialRestrictionReason = readSingleParam(resolvedParams?.reason).slice(0, 80);

  return (
    <SmokeLogin
      defaultTheme="light"
      initialEmail={initialEmail}
      initialOAuthError={initialOAuthError}
      initialRestrictionReason={initialRestrictionReason}
    />
  );
}
