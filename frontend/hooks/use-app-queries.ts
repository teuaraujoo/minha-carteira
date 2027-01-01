"use client";

import { useMemo } from "react";
import {
  keepPreviousData,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import {
  buildDefaultBudgetsQueryParams,
  DASHBOARD_MONTHS_WINDOW,
  DEFAULT_RECURRING_QUERY_PARAMS,
  DEFAULT_TRANSACTIONS_QUERY_PARAMS,
  formatYearMonthCompetence,
  getCurrentSaoPauloCompetence,
} from "@/lib/query-defaults";
import { queryKeys } from "@/lib/query-keys";
import { accountsService } from "@/services/accounts.service";
import {
  budgetsService,
  type ListBudgetsParams,
} from "@/services/budgets.service";
import { categoriesService } from "@/services/categories.service";
import { dashboardService } from "@/services/dashboard.service";
import { friendshipsService } from "@/services/friendships.service";
import { goalsService, type GoalStatus } from "@/services/goals.service";
import { groupsService } from "@/services/groups.service";
import { notificationsService } from "@/services/notifications.service";
import { onboardingService } from "@/services/onboarding.service";
import {
  recurringTransactionsService,
  type ListRecurringTransactionsParams,
} from "@/services/recurring-transactions.service";
import {
  transactionsService,
  type ListTransactionsParams,
} from "@/services/transactions.service";
import { usersService } from "@/services/users.service";

export const FIVE_MINUTES_MS = 5 * 60_000;
export const TWO_MINUTES_MS = 2 * 60_000;
export const ONE_MINUTE_MS = 60_000;

export function useCurrentUserQuery() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => usersService.getMe(),
  });
}

export function useAccountsQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.accounts.list,
    queryFn: () => accountsService.listAccounts({ pageSize: 100 }),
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

export function useTransactionsListQuery(
  params: ListTransactionsParams,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.transactions.list(params),
    queryFn: () => transactionsService.listTransactions(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useRecurringTransactionsListQuery(
  params: ListRecurringTransactionsParams,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.recurringTransactions.list(params),
    queryFn: () => recurringTransactionsService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useBudgetsListQuery(
  params: ListBudgetsParams,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.budgets.list(params),
    queryFn: () => budgetsService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useNotificationPreferencesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.preferences,
    queryFn: () => notificationsService.getPreferences(),
    enabled,
  });
}

export function useDashboardQuery(competence: string, months = 6) {
  return useQuery({
    queryKey: queryKeys.dashboard.byCompetence(competence, months),
    queryFn: () => dashboardService.getDashboard({ competence, months }),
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

export function useReceivedFriendRequestsQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.friendships.received,
    queryFn: () => friendshipsService.listReceivedRequests(1, 50),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const received = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  return {
    ...query,
    received,
  };
}

export function useSentFriendRequestsQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.friendships.sent,
    queryFn: () => friendshipsService.listSentRequests(1, 50),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const sent = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  return {
    ...query,
    sent,
  };
}

export function useBlockedUsersQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.friendships.blocked,
    queryFn: () => friendshipsService.listBlocked(1, 50),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const blocked = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  return {
    ...query,
    blocked,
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
    enabled,
  });
}

export function useGroupsListQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.groups.list,
    queryFn: () => groupsService.listGroups(undefined, 1, 50),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const groups = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  return {
    ...query,
    groups,
  };
}

export function usePendingGroupInvitesQuery(enabled = true) {
  const query = useQuery({
    queryKey: queryKeys.groups.invites,
    queryFn: () => groupsService.listPendingInvites(1, 50),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });

  const invites = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  return {
    ...query,
    invites,
  };
}

export function useOnboardingQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.onboarding,
    queryFn: () => onboardingService.getMyOnboarding(),
    enabled,
  });
}

/** Pré-aquece em segundo plano as consultas de uma rota sem refazer chamadas já presentes em cache. */
export function prefetchRouteData(queryClient: QueryClient, href: string): void {
  const competence = getCurrentSaoPauloCompetence();
  const competenceParam = formatYearMonthCompetence(
    competence.year,
    competence.month,
  );

  switch (href) {
    case "/": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.dashboard.byCompetence(
          competenceParam,
          DASHBOARD_MONTHS_WINDOW,
        ),
        queryFn: () =>
          dashboardService.getDashboard({
            competence: competenceParam,
            months: DASHBOARD_MONTHS_WINDOW,
          }),
      });
      return;
    }
    case "/accounts": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.accounts.list,
        queryFn: () => accountsService.listAccounts({ pageSize: 100 }),
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.categories.list,
        queryFn: () => categoriesService.listCategories({ pageSize: 100 }),
      });
      return;
    }
    case "/transactions": {
      const params = DEFAULT_TRANSACTIONS_QUERY_PARAMS;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.transactions.list(params),
        queryFn: () => transactionsService.listTransactions(params),
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.accounts.list,
        queryFn: () => accountsService.listAccounts({ pageSize: 100 }),
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.categories.list,
        queryFn: () => categoriesService.listCategories({ pageSize: 100 }),
      });
      return;
    }
    case "/recurring-transactions": {
      const params = DEFAULT_RECURRING_QUERY_PARAMS;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.recurringTransactions.list(params),
        queryFn: () => recurringTransactionsService.list(params),
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.accounts.list,
        queryFn: () => accountsService.listAccounts({ pageSize: 100 }),
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.categories.list,
        queryFn: () => categoriesService.listCategories({ pageSize: 100 }),
      });
      return;
    }
    case "/budgets": {
      const params = buildDefaultBudgetsQueryParams(
        competence.year,
        competence.month,
      );
      void queryClient.prefetchQuery({
        queryKey: queryKeys.budgets.list(params),
        queryFn: () => budgetsService.list(params),
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.categories.list,
        queryFn: () => categoriesService.listCategories({ pageSize: 100 }),
      });
      return;
    }
    case "/categories": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.categories.list,
        queryFn: () => categoriesService.listCategories({ pageSize: 100 }),
      });
      return;
    }
    case "/goals": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.goals.list("ALL"),
        queryFn: () => goalsService.listGoals(undefined, 1, 50),
      });
      return;
    }
    case "/groups": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.groups.list,
        queryFn: () => groupsService.listGroups(undefined, 1, 50),
        staleTime: TWO_MINUTES_MS,
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.groups.invites,
        queryFn: () => groupsService.listPendingInvites(1, 50),
        staleTime: TWO_MINUTES_MS,
      });
      return;
    }
    case "/friends": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.friendships.friends,
        queryFn: () => friendshipsService.listFriends(1, 50),
        staleTime: TWO_MINUTES_MS,
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.friendships.received,
        queryFn: () => friendshipsService.listReceivedRequests(1, 50),
        staleTime: TWO_MINUTES_MS,
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.friendships.sent,
        queryFn: () => friendshipsService.listSentRequests(1, 50),
        staleTime: TWO_MINUTES_MS,
      });
      return;
    }
    case "/settings": {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.notifications.preferences,
        queryFn: () => notificationsService.getPreferences(),
      });
      return;
    }
    default:
      return;
  }
}

/** Aquece silenciosamente os dados mais acessados da sessão para tornar instantânea até a primeira troca de aba. */
export function prefetchCoreAppData(queryClient: QueryClient): void {
  prefetchRouteData(queryClient, "/accounts");
  prefetchRouteData(queryClient, "/transactions");
  prefetchRouteData(queryClient, "/budgets");
  prefetchRouteData(queryClient, "/goals");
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
    queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.recurringTransactions.all,
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ]);
}

/** Invalida categorias e dados dependentes (orçamentos, transações, recorrências e dashboard). */
export async function invalidateCategoriesAndDashboard(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.recurringTransactions.all,
    }),
  ]);
}

/** Invalida consultas impactadas por criação, confirmação ou exclusão de transações. */
export async function invalidateAfterTransactionMutation(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.goals.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.groups.all }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.recurringTransactions.all,
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ]);
}

/** Invalida consultas impactadas por criação, edição, status ou processamento de recorrências. */
export async function invalidateAfterRecurringMutation(
  queryClient: QueryClient,
  affectedTransactions = false,
): Promise<void> {
  const tasks: Array<Promise<void>> = [
    queryClient.invalidateQueries({
      queryKey: queryKeys.recurringTransactions.all,
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ];
  if (affectedTransactions) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    );
  }
  await Promise.all(tasks);
}

/** Invalida consultas impactadas por criação, edição, cópia ou exclusão de orçamentos. */
export async function invalidateAfterBudgetMutation(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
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
    queryClient.invalidateQueries({ queryKey: queryKeys.groups.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ];
  if (affectedBalance) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    );
  }
  await Promise.all(tasks);
}

/** Invalida consultas impactadas por grupos, convites e contribuições em grupos. */
export async function invalidateAfterGroupMutation(
  queryClient: QueryClient,
  affectedBalance = false,
): Promise<void> {
  const tasks: Array<Promise<void>> = [
    queryClient.invalidateQueries({ queryKey: queryKeys.groups.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.onboarding }),
  ];
  if (affectedBalance) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    );
  }
  await Promise.all(tasks);
}
