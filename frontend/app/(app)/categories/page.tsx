import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { CategoriesView } from "@/components/categories/categories-view";
import { prefetchCategoriesList } from "@/lib/server-prefetchers";
import { createServerQueryClient } from "@/lib/server-query-client";

export default async function CategoriesPage() {
  const queryClient = createServerQueryClient();

  await prefetchCategoriesList(queryClient);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CategoriesView />
    </HydrationBoundary>
  );
}
