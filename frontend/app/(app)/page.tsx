import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getCurrentSaoPauloCompetence } from "@/lib/query-defaults";
import { prefetchDashboard } from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function HomePage() {
  const initialCompetence = getCurrentSaoPauloCompetence();
  const queryClient = createServerQueryClient();

  await prefetchDashboard(
    queryClient,
    initialCompetence.year,
    initialCompetence.month,
  );

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardView initialCompetence={initialCompetence} />
    </HydrationBoundary>
  );
}
