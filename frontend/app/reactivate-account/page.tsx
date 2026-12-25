import type { Metadata } from "next";

import { SmokeReactivateAccount } from "@/components/ui/smoke-reactivate-account";

export const metadata: Metadata = {
  title: "Reativar conta | Minha Carteira",
  description: "Solicite um link ou confirme a reativação da sua conta no Minha Carteira.",
};

type ReactivateAccountPageProps = {
  searchParams: Promise<{
    token?: string | string[];
    email?: string | string[];
    deactivatedAt?: string | string[];
  }>;
};

export default async function ReactivateAccountPage({
  searchParams,
}: ReactivateAccountPageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : undefined;
  const email = typeof params.email === "string" ? params.email : undefined;
  const deactivatedAt =
    typeof params.deactivatedAt === "string" ? params.deactivatedAt : undefined;

  return (
    <SmokeReactivateAccount
      token={token}
      initialEmail={email}
      deactivatedAt={deactivatedAt}
      defaultTheme="light"
    />
  );
}
