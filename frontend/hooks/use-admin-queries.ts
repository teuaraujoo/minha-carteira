"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import { ONE_MINUTE_MS, TWO_MINUTES_MS } from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import {
  adminService,
  type ListAdminAuditLogsParams,
  type ListAdminDefaultCategoriesParams,
  type ListAdminFailuresParams,
  type ListAdminInvitesParams,
  type ListAdminRecurringHealthParams,
  type ListAdminUsersParams,
} from "@/services/admin.service";

const THIRTY_SECONDS_MS = 30_000;

export function useAdminOverviewQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.admin.overview,
    queryFn: () => adminService.getOverview(),
    staleTime: THIRTY_SECONDS_MS,
    enabled,
  });
}

export function useAdminSettingsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.admin.settings,
    queryFn: () => adminService.getSettings(),
    staleTime: ONE_MINUTE_MS,
    enabled,
  });
}

export function useAdminInvitesQuery(
  params: ListAdminInvitesParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.invites(params),
    queryFn: () => adminService.listInvites(params),
    staleTime: THIRTY_SECONDS_MS,
    enabled,
  });
}

export function useAdminUsersQuery(
  params: ListAdminUsersParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.users(params),
    queryFn: () => adminService.listUsers(params),
    staleTime: THIRTY_SECONDS_MS,
    enabled,
  });
}

export function useAdminUserDetailQuery(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.admin.userDetail(userId ?? ""),
    queryFn: () => adminService.getUserDetail(userId!),
    staleTime: THIRTY_SECONDS_MS,
    enabled: enabled && Boolean(userId),
  });
}

export function useAdminFailuresQuery(
  params: ListAdminFailuresParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.failures(params),
    queryFn: () => adminService.listFailures(params),
    staleTime: THIRTY_SECONDS_MS,
    enabled,
  });
}

export function useAdminFailureDetailQuery(
  failureId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.failureDetail(failureId ?? ""),
    queryFn: () => adminService.getFailureDetail(failureId!),
    staleTime: THIRTY_SECONDS_MS,
    enabled: enabled && Boolean(failureId),
  });
}

export function useAdminRecurringHealthQuery(
  params: ListAdminRecurringHealthParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.recurringHealth(params),
    queryFn: () => adminService.listRecurringHealth(params),
    staleTime: THIRTY_SECONDS_MS,
    enabled,
  });
}

export function useAdminDefaultCategoriesQuery(
  params: ListAdminDefaultCategoriesParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.defaultCategories(params),
    queryFn: () => adminService.listDefaultCategories(params),
    staleTime: TWO_MINUTES_MS,
    enabled,
  });
}

export function useAdminAuditLogsQuery(
  params: ListAdminAuditLogsParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.admin.auditLogs(params),
    queryFn: () => adminService.listAuditLogs(params),
    staleTime: THIRTY_SECONDS_MS,
    enabled,
  });
}

export async function invalidateAdminInvitesAndOverview(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin", "invites"] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.settings }),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview }),
    queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
  ]);
}

export async function invalidateAdminUsersAndOverview(
  queryClient: QueryClient,
  userId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
    ...(userId
      ? [queryClient.invalidateQueries({ queryKey: queryKeys.admin.userDetail(userId) })]
      : []),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview }),
    queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
  ]);
}

export async function invalidateAdminFailuresAndOverview(
  queryClient: QueryClient,
  failureId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin", "failures"] }),
    ...(failureId
      ? [
          queryClient.invalidateQueries({
            queryKey: queryKeys.admin.failureDetail(failureId),
          }),
        ]
      : []),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview }),
    queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
  ]);
}

export async function invalidateAdminJobsAndOverview(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin", "recurring-health"] }),
    queryClient.invalidateQueries({ queryKey: ["admin", "failures"] }),
    queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview }),
    queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
  ]);
}

export async function invalidateAdminDefaultCategoriesAndOverview(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin", "default-categories"] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview }),
    queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
    queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
  ]);
}
