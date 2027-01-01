import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { TransactionsView } from "@/components/transactions/transactions-view";
import {
  prefetchAccountsList,
  prefetchCategoriesList,
  prefetchDefaultTransactions,
} from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function TransactionsPage() {
  const queryClient = createServerQueryClient();

  await Promise.all([
    prefetchDefaultTransactions(queryClient),
    prefetchAccountsList(queryClient),
    prefetchCategoriesList(queryClient),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <TransactionsView />
    </HydrationBoundary>
  );
}
