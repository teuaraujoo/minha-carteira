import type { Metadata } from "next";

import { SmokeResetPassword } from "@/components/ui/smoke-reset-password";

export const metadata: Metadata = {
  title: "Criar nova senha | Minha Carteira",
  description: "Defina uma nova senha para acessar sua conta do Minha Carteira.",
};

type ResetPasswordPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : undefined;

  return <SmokeResetPassword token={token} defaultTheme="light" />;
}
