import { AccountDetailView } from "@/components/accounts/account-detail-view";

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ accountId: string }>;
}) {
  const { accountId } = await params;

  return <AccountDetailView accountId={accountId} />;
}
