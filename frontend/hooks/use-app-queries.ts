"use client";

import { useMemo } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { accountsService } from "@/services/accounts.service";
import { categoriesService } from "@/services/categories.service";
import { dashboardService } from "@/services/dashboard.service";
import { friendshipsService } from "@/services/friendships.service";
import { goalsService, type GoalStatus } from "@/services/goals.service";
import { notificationsService } from "@/services/notifications.service";
import { onboardingService } from "@/services/onboarding.service";
import { usersService } from "@/services/users.service";

export const FIVE_MINUTES_MS = 5 * 60_000;
export const TWO_MINUTES_MS = 2 * 60_000;
export const ONE_MINUTE_MS = 60_000;

export function useCurrentUserQuery() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => usersService.getMe(),
    staleTime: FIVE_MINUTES_MS,
  });
}

export function useAccountsQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.accounts.list,
    queryFn: () => accountsService.listAccounts({ pageSize: 100 }),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const accounts = useMemo(() => query.data?.items ?? [], [query.data?.items]);
  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.status === "ACTIVE"),
    [accounts],
  );

  return {
    ...query,
    accounts,
    activeAccounts,
  };
}

export function useCategoriesQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.categories.list,
    queryFn: () => categoriesService.listCategories({ pageSize: 100 }),
    staleTime: FIVE_MINUTES_MS,
    enabled,
  });

  const categories = useMemo(
    () => query.data?.items ?? [],
    [query.data?.items],
  );

  return {
    ...query,
    categories,
  };
}

export function useNotificationPreferencesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.preferences,
    queryFn: () => notificationsService.getPreferences(),
    staleTime: FIVE_MINUTES_MS,
    enabled,
  });
}

export function useDashboardQuery(competence: string, months = 6) {
  return useQuery({
    queryKey: queryKeys.dashboard.byCompetence(competence, months),
    queryFn: () => dashboardService.getDashboard({ competence, months }),
    staleTime: ONE_MINUTE_MS,
  });
}

export function useFriendsQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.friendships.friends,
    queryFn: () => friendshipsService.listFriends(1, 50),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const friends = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  return {
    ...query,
    friends,
  };
}

export function useGoalsListQuery(
  status: "ALL" | GoalStatus = "ALL",
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.goals.list(status),
    queryFn: () =>
      goalsService.listGoals(status === "ALL" ? undefined : status, 1, 50),
    staleTime: ONE_MINUTE_MS,
    enabled,
  });
}

export function useOnboardingQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.onboarding,
    queryFn: () => onboardingService.getMyOnboarding(),
    staleTime: FIVE_MINUTES_MS,
    enabled,
  });
}

/** Invalida o estado e progresso do checklist de onboarding do usuário. */
export async function invalidateOnboarding(
  queryClient: QueryClient,
): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.onboarding });
}

/** Invalida contas, dashboard e checklist após criação, edição, exclusão ou movimentação de saldo. */
export async function invalidateAccountsAndDashboard(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ]);
}

/** Invalida categorias e dados dependentes (orçamentos/dashboard). */
export async function invalidateCategoriesAndDashboard(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
  ]);
}

/** Invalida consultas impactadas por criação, confirmação ou exclusão de transações. */
export async function invalidateAfterTransactionMutation(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.goals.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ]);
}

/** Invalida consultas impactadas por metas e contribuições de metas. */
export async function invalidateAfterGoalMutation(
  queryClient: QueryClient,
  affectedBalance = false,
): Promise<void> {
  const tasks: Array<Promise<void>> = [
    queryClient.invalidateQueries({ queryKey: queryKeys.goals.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ];
  if (affectedBalance) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    );
  }
  await Promise.all(tasks);
}
