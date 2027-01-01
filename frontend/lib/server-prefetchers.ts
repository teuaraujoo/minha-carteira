import type { QueryClient } from "@tanstack/react-query";
import {
  buildDefaultBudgetsQueryParams,
  DASHBOARD_MONTHS_WINDOW,
  DEFAULT_RECURRING_QUERY_PARAMS,
  DEFAULT_TRANSACTIONS_QUERY_PARAMS,
  formatYearMonthCompetence,
} from "@/lib/query-defaults";
import { queryKeys } from "@/lib/query-keys";
import { serverApiGet } from "@/lib/server-api";
import { safePrefetchQuery } from "@/lib/server-query-client";
import type {
  AccountDto,
  ListAccountsMetaDto,
} from "@/services/accounts.service";
import type {
  BudgetDto,
  ListBudgetsMetaDto,
} from "@/services/budgets.service";
import type {
  CategoryDto,
  ListCategoriesMetaDto,
} from "@/services/categories.service";
import type { DashboardResponseDto } from "@/services/dashboard.service";
import type {
  FriendshipDto,
  PaginationMetaDto,
} from "@/services/friendships.service";
import type { GoalSummaryDto } from "@/services/goals.service";
import type {
  GroupSummaryDto,
  PendingGroupInviteDto,
} from "@/services/groups.service";
import type {
  ListRecurringTransactionsMetaDto,
  RecurringTransactionDto,
} from "@/services/recurring-transactions.service";
import type {
  TransactionDto,
  TransactionListMetaDto,
} from "@/services/transactions.service";

export function prefetchAccountsList(queryClient: QueryClient) {
  return safePrefetchQuery(queryClient, queryKeys.accounts.list, async () => {
    const { data, meta } = await serverApiGet<AccountDto[], ListAccountsMetaDto>(
      "/api/v1/accounts",
      { pageSize: 100 },
    );
    return { items: data, meta };
  });
}

export function prefetchCategoriesList(queryClient: QueryClient) {
  return safePrefetchQuery(queryClient, queryKeys.categories.list, async () => {
    const { data, meta } = await serverApiGet<
      CategoryDto[],
      ListCategoriesMetaDto
    >("/api/v1/categories", { pageSize: 100 });
    return { items: data, meta };
  });
}

export function prefetchDashboard(
  queryClient: QueryClient,
  year: number,
  month: number,
) {
  const competence = formatYearMonthCompetence(year, month);
  return safePrefetchQuery(
    queryClient,
    queryKeys.dashboard.byCompetence(competence, DASHBOARD_MONTHS_WINDOW),
    async () => {
      const { data } = await serverApiGet<DashboardResponseDto>(
        "/api/v1/dashboard",
        { competence, months: DASHBOARD_MONTHS_WINDOW },
      );
      return data;
    },
  );
}

export function prefetchDefaultTransactions(queryClient: QueryClient) {
  const params = DEFAULT_TRANSACTIONS_QUERY_PARAMS;
  return safePrefetchQuery(
    queryClient,
    queryKeys.transactions.list(params),
    async () => {
      const { data, meta } = await serverApiGet<
        TransactionDto[],
        TransactionListMetaDto
      >("/api/v1/transactions", {
        page: params.page,
        pageSize: params.pageSize,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      });
      return { items: data, meta };
    },
  );
}

export function prefetchDefaultRecurringTransactions(queryClient: QueryClient) {
  const params = DEFAULT_RECURRING_QUERY_PARAMS;
  return safePrefetchQuery(
    queryClient,
    queryKeys.recurringTransactions.list(params),
    async () => {
      const { data, meta } = await serverApiGet<
        RecurringTransactionDto[],
        ListRecurringTransactionsMetaDto
      >("/api/v1/recurring-transactions", {
        page: params.page,
        pageSize: params.pageSize,
        status: params.status,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      });
      return { items: data, meta };
    },
  );
}

export function prefetchDefaultBudgets(
  queryClient: QueryClient,
  year: number,
  month: number,
) {
  const params = buildDefaultBudgetsQueryParams(year, month);
  return safePrefetchQuery(
    queryClient,
    queryKeys.budgets.list(params),
    async () => {
      const { data, meta } = await serverApiGet<BudgetDto[], ListBudgetsMetaDto>(
        "/api/v1/budgets",
        {
          year: params.year,
          month: params.month,
          page: params.page,
          pageSize: params.pageSize,
          alertStatus: params.alertStatus,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        },
      );
      return { items: data, meta };
    },
  );
}

export function prefetchGoalsList(queryClient: QueryClient) {
  return safePrefetchQuery(
    queryClient,
    queryKeys.goals.list("ALL"),
    async () => {
      const { data, meta } = await serverApiGet<
        GoalSummaryDto[],
        PaginationMetaDto
      >("/api/v1/goals", { page: 1, pageSize: 50 });
      return { items: data, meta };
    },
  );
}

export function prefetchGroupsOverview(queryClient: QueryClient) {
  return Promise.all([
    safePrefetchQuery(queryClient, queryKeys.groups.list, async () => {
      const { data, meta } = await serverApiGet<
        GroupSummaryDto[],
        PaginationMetaDto
      >("/api/v1/groups", { page: 1, pageSize: 50 });
      return { items: data, meta };
    }),
    safePrefetchQuery(queryClient, queryKeys.groups.invites, async () => {
      const { data, meta } = await serverApiGet<
        PendingGroupInviteDto[],
        PaginationMetaDto
      >("/api/v1/groups/invites", { page: 1, pageSize: 50 });
      return { items: data, meta };
    }),
  ]);
}

export function prefetchFriendshipsOverview(queryClient: QueryClient) {
  return Promise.all([
    safePrefetchQuery(queryClient, queryKeys.friendships.friends, async () => {
      const { data, meta } = await serverApiGet<
        FriendshipDto[],
        PaginationMetaDto
      >("/api/v1/friendships", { page: 1, pageSize: 50 });
      return { items: data, meta };
    }),
    safePrefetchQuery(queryClient, queryKeys.friendships.received, async () => {
      const { data, meta } = await serverApiGet<
        FriendshipDto[],
        PaginationMetaDto
      >("/api/v1/friendships/requests/received", { page: 1, pageSize: 50 });
      return { items: data, meta };
    }),
    safePrefetchQuery(queryClient, queryKeys.friendships.sent, async () => {
      const { data, meta } = await serverApiGet<
        FriendshipDto[],
        PaginationMetaDto
      >("/api/v1/friendships/requests/sent", { page: 1, pageSize: 50 });
      return { items: data, meta };
    }),
    safePrefetchQuery(queryClient, queryKeys.friendships.blocked, async () => {
      const { data, meta } = await serverApiGet<
        FriendshipDto[],
        PaginationMetaDto
      >("/api/v1/friendships/blocked", { page: 1, pageSize: 50 });
      return { items: data, meta };
    }),
  ]);
}
