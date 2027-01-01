import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { SettingsView } from "@/components/settings/settings-view";
import { queryKeys } from "@/lib/query-keys";
import { serverApiGet } from "@/lib/server-api";
import {
  createServerQueryClient,
  safePrefetchQuery,
} from "@/lib/server-query-client";
import type { NotificationPreferencesDto } from "@/services/notifications.service";

export default async function SettingsPage() {
  const queryClient = createServerQueryClient();

  await safePrefetchQuery(
    queryClient,
    queryKeys.notifications.preferences,
    async () => {
      const { data } = await serverApiGet<NotificationPreferencesDto>(
        "/api/v1/notifications/preferences",
      );
      return data;
    },
  );

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <SettingsView />
    </HydrationBoundary>
  );
}
