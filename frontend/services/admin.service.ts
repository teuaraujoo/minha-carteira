"use client";

import { apiRequest, type QueryParamValue } from "@/services/api-client";

export type AdminOperationalFailureSource =
  | "EMAIL"
  | "NOTIFICATION"
  | "RECURRING_PROCESSING"
  | "ACCOUNT_PURGE";

export type AdminOperationalFailureSeverity = "WARNING" | "ERROR";

export type AdminInviteStatusFilter = "PENDING" | "USED" | "REVOKED" | "EXPIRED";

export type AdminFailureResolvedFilter = "open" | "resolved" | "all";

export type AdminUserRole = "USER" | "ADMIN";
export type AdminUserStatus = "ACTIVE" | "INACTIVE";
export type AdminDeactivationSource = "SELF" | "ADMIN";
export type AdminUserCapability = "TELEGRAM_TRANSACTIONS";
export type AdminCategoryStatus = "ACTIVE" | "INACTIVE";

export type AdminAuditAction =
  | "USER_DEACTIVATED"
  | "USER_REACTIVATED"
  | "USER_SESSIONS_REVOKED"
  | "USER_CAPABILITIES_UPDATED"
  | "SYSTEM_SETTING_UPDATED"
  | "INVITE_CREATED"
  | "INVITE_RESENT"
  | "INVITE_REVOKED"
  | "FAILURE_RESOLVED"
  | "FAILURE_REOPENED"
  | "JOB_RECURRING_TRIGGERED"
  | "JOB_PURGE_TRIGGERED"
  | "DEFAULT_CATEGORY_CREATED"
  | "DEFAULT_CATEGORY_UPDATED"
  | "DEFAULT_CATEGORY_STATUS_CHANGED";

export interface AdminPaginationMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedAdminResult<T> {
  items: T[];
  pagination: AdminPaginationMetaDto;
}

export interface AdminUserSummaryDto {
  id: string;
  username: string;
  name: string;
  email: string;
}

export interface AdminOverviewDto {
  users: {
    total: number;
    active: number;
    inactiveSelf: number;
    suspendedByAdmin: number;
    newLast7Days: number;
    newLast30Days: number;
    onboardingCompletedCount: number;
  };
  access: {
    inviteOnlyEnabled: boolean;
    pendingInvites: number;
    usedInvites: number;
    expiredPendingInvites: number;
  };
  health: {
    openFailuresTotal: number;
    openFailuresLast24h: number;
    openFailuresBySource: Record<AdminOperationalFailureSource, number>;
    failingRecurringRulesCount: number;
    activeRecurringRulesCount: number;
  };
  categories: {
    defaultTotal: number;
    defaultActive: number;
  };
}

export interface AdminSettingsDto {
  inviteOnlyEnabled: boolean;
  updatedAt: string | null;
}

export interface AdminCreatedInviteDto {
  id: string;
  email: string;
  status: "PENDING" | "USED" | "REVOKED";
  expiresAt: string;
  createdAt: string;
}

export interface AdminInviteItemDto {
  id: string;
  email: string;
  status: string;
  effectiveStatus: AdminInviteStatusFilter;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
  invitedBy: AdminUserSummaryDto | null;
  usedBy: AdminUserSummaryDto | null;
}

export interface AdminUserListItemDto {
  id: string;
  username: string;
  name: string;
  email: string;
  phone: string;
  role: AdminUserRole;
  status: AdminUserStatus;
  capabilities: AdminUserCapability[];
  deactivatedByType: AdminDeactivationSource | null;
  deactivationReason: string | null;
  inactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserDetailDto extends AdminUserListItemDto {
  profileImage: {
    url: string;
    expiresAt: string;
  } | null;
  deactivatedBy: AdminUserSummaryDto | null;
  onboardingCompletedAt: string | null;
  activeSessionsCount: number;
  counts: {
    accounts: number;
    transactions: number;
    recurringTransactions: number;
  };
}

export interface AdminFailureItemDto {
  id: string;
  source: AdminOperationalFailureSource;
  severity: AdminOperationalFailureSeverity;
  operation: string;
  userId: string | null;
  entityType: string | null;
  entityId: string | null;
  errorCode: string | null;
  errorMessage: string;
  metadata: Record<string, unknown> | null;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  resolutionNote: string | null;
  createdAt: string;
  user: AdminUserSummaryDto | null;
  resolvedBy: AdminUserSummaryDto | null;
}

export interface AdminRecurringHealthItemDto {
  id: string;
  name: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  status: "ACTIVE" | "INACTIVE" | "CLOSED";
  nextRunDate: string;
  lastProcessedAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  consecutiveFailures: number;
  user: AdminUserSummaryDto;
}

export interface AdminDefaultCategoryDto {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  isDefault: boolean;
  status: AdminCategoryStatus;
  transactionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogDto {
  id: string;
  actorUserId: string | null;
  action: AdminAuditAction;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: AdminUserSummaryDto | null;
}

export interface ProcessDueRecurringResultDto {
  referenceDate: string;
  batchesProcessed: number;
  rulesScanned: number;
  rulesProcessed: number;
  transactionsCreated: number;
  rulesClosed: number;
  rulesSkippedLocked: number;
  rulesSkippedInactiveEntity: number;
  rulesFailed: number;
}

export interface PurgeInactiveAccountsSummaryDto {
  cutoffDate: string;
  processedCount: number;
  deletedCount: number;
  deferredCount: number;
  failedCount: number;
  transferredGroupsCount: number;
  emailFailedCount: number;
}

export interface ListAdminInvitesParams {
  page?: number;
  pageSize?: number;
  status?: AdminInviteStatusFilter;
  search?: string;
}

export interface ListAdminUsersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: AdminUserStatus;
  role?: AdminUserRole;
  deactivatedByType?: AdminDeactivationSource;
  capability?: AdminUserCapability;
}

export interface ListAdminFailuresParams {
  page?: number;
  pageSize?: number;
  source?: AdminOperationalFailureSource;
  severity?: AdminOperationalFailureSeverity;
  resolved?: AdminFailureResolvedFilter;
  userId?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ListAdminRecurringHealthParams {
  page?: number;
  pageSize?: number;
  onlyFailing?: boolean;
  search?: string;
}

export interface ListAdminDefaultCategoriesParams {
  status?: AdminCategoryStatus;
}

export interface ListAdminAuditLogsParams {
  page?: number;
  pageSize?: number;
  action?: AdminAuditAction;
  targetType?: string;
  actorUserId?: string;
  dateFrom?: string;
  dateTo?: string;
}

function toQueryRecord(params: object): Record<string, QueryParamValue> {
  return params as Record<string, QueryParamValue>;
}

export const adminService = {
  async getOverview(): Promise<AdminOverviewDto> {
    const { data } = await apiRequest<AdminOverviewDto>("/api/v1/admin/overview");
    return data;
  },

  async getSettings(): Promise<AdminSettingsDto> {
    const { data } = await apiRequest<AdminSettingsDto>("/api/v1/admin/settings");
    return data;
  },

  async updateInviteOnly(enabled: boolean): Promise<AdminSettingsDto> {
    const { data } = await apiRequest<AdminSettingsDto>(
      "/api/v1/admin/settings/invite-only",
      {
        method: "PATCH",
        body: { enabled },
      },
    );
    return data;
  },

  async listInvites(
    params: ListAdminInvitesParams = {},
  ): Promise<PaginatedAdminResult<AdminInviteItemDto>> {
    const { data, meta } = await apiRequest<
      AdminInviteItemDto[],
      AdminPaginationMetaDto
    >("/api/v1/admin/invites", {
      query: toQueryRecord(params),
    });
    return { items: data, pagination: meta };
  },

  async createInvite(email: string): Promise<AdminCreatedInviteDto> {
    const { data } = await apiRequest<AdminCreatedInviteDto>("/api/v1/admin/invites", {
      method: "POST",
      body: { email },
    });
    return data;
  },

  async resendInvite(inviteId: string): Promise<AdminCreatedInviteDto> {
    const { data } = await apiRequest<AdminCreatedInviteDto>(
      `/api/v1/admin/invites/${encodeURIComponent(inviteId)}/resend`,
      { method: "POST" },
    );
    return data;
  },

  async revokeInvite(inviteId: string): Promise<AdminInviteItemDto> {
    const { data } = await apiRequest<AdminInviteItemDto>(
      `/api/v1/admin/invites/${encodeURIComponent(inviteId)}/revoke`,
      { method: "POST" },
    );
    return data;
  },

  async listUsers(
    params: ListAdminUsersParams = {},
  ): Promise<PaginatedAdminResult<AdminUserListItemDto>> {
    const { data, meta } = await apiRequest<
      AdminUserListItemDto[],
      AdminPaginationMetaDto
    >("/api/v1/admin/users", {
      query: toQueryRecord(params),
    });
    return { items: data, pagination: meta };
  },

  async getUserDetail(userId: string): Promise<AdminUserDetailDto> {
    const { data } = await apiRequest<AdminUserDetailDto>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}`,
    );
    return data;
  },

  async deactivateUser(
    userId: string,
    reason?: string | null,
  ): Promise<AdminUserDetailDto> {
    const { data } = await apiRequest<AdminUserDetailDto>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/deactivate`,
      {
        method: "POST",
        body: reason !== undefined ? { reason } : {},
      },
    );
    return data;
  },

  async reactivateUser(userId: string): Promise<AdminUserDetailDto> {
    const { data } = await apiRequest<AdminUserDetailDto>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/reactivate`,
      { method: "POST" },
    );
    return data;
  },

  async revokeUserSessions(userId: string): Promise<{ revokedCount: number }> {
    const { data } = await apiRequest<{ revokedCount: number }>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/revoke-sessions`,
      { method: "POST" },
    );
    return data;
  },

  async updateUserCapabilities(
    userId: string,
    capabilities: AdminUserCapability[],
  ): Promise<AdminUserDetailDto> {
    const { data } = await apiRequest<AdminUserDetailDto>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/capabilities`,
      {
        method: "PATCH",
        body: { capabilities },
      },
    );
    return data;
  },

  async listFailures(
    params: ListAdminFailuresParams = {},
  ): Promise<PaginatedAdminResult<AdminFailureItemDto>> {
    const { data, meta } = await apiRequest<
      AdminFailureItemDto[],
      AdminPaginationMetaDto
    >("/api/v1/admin/failures", {
      query: toQueryRecord(params),
    });
    return { items: data, pagination: meta };
  },

  async getFailureDetail(failureId: string): Promise<AdminFailureItemDto> {
    const { data } = await apiRequest<AdminFailureItemDto>(
      `/api/v1/admin/failures/${encodeURIComponent(failureId)}`,
    );
    return data;
  },

  async resolveFailure(
    failureId: string,
    note?: string | null,
  ): Promise<AdminFailureItemDto> {
    const { data } = await apiRequest<AdminFailureItemDto>(
      `/api/v1/admin/failures/${encodeURIComponent(failureId)}/resolve`,
      {
        method: "PATCH",
        body: note !== undefined ? { note } : {},
      },
    );
    return data;
  },

  async reopenFailure(failureId: string): Promise<AdminFailureItemDto> {
    const { data } = await apiRequest<AdminFailureItemDto>(
      `/api/v1/admin/failures/${encodeURIComponent(failureId)}/reopen`,
      { method: "PATCH" },
    );
    return data;
  },

  async listRecurringHealth(
    params: ListAdminRecurringHealthParams = {},
  ): Promise<PaginatedAdminResult<AdminRecurringHealthItemDto>> {
    const query: Record<string, QueryParamValue> = {
      ...(params.page !== undefined ? { page: params.page } : {}),
      ...(params.pageSize !== undefined ? { pageSize: params.pageSize } : {}),
      ...(params.onlyFailing !== undefined
        ? { onlyFailing: String(params.onlyFailing) }
        : {}),
      ...(params.search ? { search: params.search } : {}),
    };
    const { data, meta } = await apiRequest<
      AdminRecurringHealthItemDto[],
      AdminPaginationMetaDto
    >("/api/v1/admin/recurring-health", { query });
    return { items: data, pagination: meta };
  },

  async runRecurringJob(): Promise<ProcessDueRecurringResultDto> {
    const { data } = await apiRequest<ProcessDueRecurringResultDto>(
      "/api/v1/admin/jobs/recurring/run",
      { method: "POST" },
    );
    return data;
  },

  async runPurgeInactiveJob(): Promise<PurgeInactiveAccountsSummaryDto> {
    const { data } = await apiRequest<PurgeInactiveAccountsSummaryDto>(
      "/api/v1/admin/jobs/purge-inactive/run",
      { method: "POST" },
    );
    return data;
  },

  async listDefaultCategories(
    params: ListAdminDefaultCategoriesParams = {},
  ): Promise<AdminDefaultCategoryDto[]> {
    const { data } = await apiRequest<AdminDefaultCategoryDto[]>(
      "/api/v1/admin/default-categories",
      { query: toQueryRecord(params) },
    );
    return data;
  },

  async createDefaultCategory(payload: {
    name: string;
    color?: string | null;
    icon?: string | null;
  }): Promise<AdminDefaultCategoryDto> {
    const { data } = await apiRequest<AdminDefaultCategoryDto>(
      "/api/v1/admin/default-categories",
      {
        method: "POST",
        body: payload,
      },
    );
    return data;
  },

  async updateDefaultCategory(
    categoryId: string,
    payload: {
      name?: string;
      color?: string | null;
      icon?: string | null;
    },
  ): Promise<AdminDefaultCategoryDto> {
    const { data } = await apiRequest<AdminDefaultCategoryDto>(
      `/api/v1/admin/default-categories/${encodeURIComponent(categoryId)}`,
      {
        method: "PATCH",
        body: payload,
      },
    );
    return data;
  },

  async updateDefaultCategoryStatus(
    categoryId: string,
    status: AdminCategoryStatus,
  ): Promise<AdminDefaultCategoryDto> {
    const { data } = await apiRequest<AdminDefaultCategoryDto>(
      `/api/v1/admin/default-categories/${encodeURIComponent(categoryId)}/status`,
      {
        method: "PATCH",
        body: { status },
      },
    );
    return data;
  },

  async listAuditLogs(
    params: ListAdminAuditLogsParams = {},
  ): Promise<PaginatedAdminResult<AdminAuditLogDto>> {
    const { data, meta } = await apiRequest<
      AdminAuditLogDto[],
      AdminPaginationMetaDto
    >("/api/v1/admin/audit-logs", {
      query: toQueryRecord(params),
    });
    return { items: data, pagination: meta };
  },
};
