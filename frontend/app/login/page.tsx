import type { Metadata } from "next";

import { SmokeLogin } from "@/components/ui/smoke-login";

export const metadata: Metadata = {
  title: "Entrar | Minha Carteira",
  description: "Acesse sua conta do Minha Carteira.",
};

type LoginPageProps = {
  searchParams?: Promise<{ email?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const rawEmail = Array.isArray(resolvedParams?.email)
    ? resolvedParams.email[0]
    : resolvedParams?.email;
  const initialEmail =
    typeof rawEmail === "string" ? rawEmail.trim().slice(0, 255) : "";

  return <SmokeLogin defaultTheme="light" initialEmail={initialEmail} />;
}
