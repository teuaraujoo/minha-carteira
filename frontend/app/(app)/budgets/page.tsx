import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { BudgetsView } from "@/components/budgets/budgets-view";
import { getCurrentSaoPauloCompetence } from "@/lib/query-defaults";
import {
  prefetchCategoriesList,
  prefetchDefaultBudgets,
} from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function BudgetsPage() {
  const initialCompetence = getCurrentSaoPauloCompetence();
  const queryClient = createServerQueryClient();

  await Promise.all([
    prefetchDefaultBudgets(
      queryClient,
      initialCompetence.year,
      initialCompetence.month,
    ),
    prefetchCategoriesList(queryClient),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BudgetsView initialCompetence={initialCompetence} />
    </HydrationBoundary>
  );
}
