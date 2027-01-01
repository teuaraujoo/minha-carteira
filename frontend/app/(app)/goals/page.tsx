import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { GoalsView } from "@/components/goals/goals-view";
import { prefetchGoalsList } from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function GoalsPage() {
  const queryClient = createServerQueryClient();

  await prefetchGoalsList(queryClient);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <GoalsView />
    </HydrationBoundary>
  );
}
