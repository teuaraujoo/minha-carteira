import type { ReactNode } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider";
import { queryKeys } from "@/lib/query-keys";
import { serverApiGet } from "@/lib/server-api";
import {
  createServerQueryClient,
  safePrefetchQuery,
} from "@/lib/server-query-client";
import type { UserOnboardingDto } from "@/services/onboarding.service";
import type { UserProfileDto } from "@/services/users.service";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const queryClient = createServerQueryClient();

  await Promise.all([
    safePrefetchQuery(queryClient, queryKeys.me, async () => {
      const { data } = await serverApiGet<UserProfileDto>("/api/v1/users/me");
      return data;
    }),
    safePrefetchQuery(queryClient, queryKeys.onboarding, async () => {
      const { data } = await serverApiGet<UserOnboardingDto>(
        "/api/v1/users/me/onboarding",
      );
      return data;
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AppShell>
        <OnboardingProvider>{children}</OnboardingProvider>
      </AppShell>
    </HydrationBoundary>
  );
}
