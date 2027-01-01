import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { FriendsView } from "@/components/friends/friends-view";
import { prefetchFriendshipsOverview } from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function FriendsPage() {
  const queryClient = createServerQueryClient();

  await prefetchFriendshipsOverview(queryClient);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FriendsView />
    </HydrationBoundary>
  );
}
