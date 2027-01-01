import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { GroupsView } from "@/components/groups/groups-view";
import { prefetchGroupsOverview } from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function GroupsPage() {
  const queryClient = createServerQueryClient();

  await prefetchGroupsOverview(queryClient);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <GroupsView />
    </HydrationBoundary>
  );
}
