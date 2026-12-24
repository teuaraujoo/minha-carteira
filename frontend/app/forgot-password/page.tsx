import type { Metadata } from "next";

import { SmokeForgotPassword } from "@/components/ui/smoke-forgot-password";

export const metadata: Metadata = {
  title: "Redefinir senha | Minha Carteira",
  description: "Solicite um link para redefinir sua senha no Minha Carteira.",
};

type ForgotPasswordPageProps = {
  searchParams: Promise<{ email?: string | string[] }>;
};

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : undefined;

  return <SmokeForgotPassword initialEmail={email} defaultTheme="light" />;
}
