import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AccountsView } from "@/components/accounts/accounts-view";
import {
  prefetchAccountsList,
  prefetchCategoriesList,
} from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function AccountsPage() {
  const queryClient = createServerQueryClient();

  await Promise.all([
    prefetchAccountsList(queryClient),
    prefetchCategoriesList(queryClient),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AccountsView />
    </HydrationBoundary>
  );
}
