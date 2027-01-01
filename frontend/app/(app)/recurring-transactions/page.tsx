import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { RecurringTransactionsView } from "@/components/recurring-transactions/recurring-transactions-view";
import {
  prefetchAccountsList,
  prefetchCategoriesList,
  prefetchDefaultRecurringTransactions,
} from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function RecurringTransactionsPage() {
  const queryClient = createServerQueryClient();

  await Promise.all([
    prefetchDefaultRecurringTransactions(queryClient),
    prefetchAccountsList(queryClient),
    prefetchCategoriesList(queryClient),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RecurringTransactionsView />
    </HydrationBoundary>
  );
}
