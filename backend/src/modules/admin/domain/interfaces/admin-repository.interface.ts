import type { PaginationInput } from "../../../../shared/application/contracts/pagination.contract.js";
import type {
  OperationalFailureSeverity,
  OperationalFailureSource,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import type { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type {
  UserCapabilities,
  UserDeactivationSource,
  UserRoles,
  UserStatus,
} from "../../../users/domain/enums/users.enums.js";
import type {
  AdminAuditLogDto,
  AdminDefaultCategoryDto,
  AdminFailureItemDto,
  AdminInviteItemDto,
  AdminOverviewDto,
  AdminRecurringHealthItemDto,
  AdminSettingsDto,
  AdminUserDetailDto,
  AdminUserListItemDto,
} from "../../application/dto/admin.dto.js";
import type {
  AdminAuditAction,
  AdminFailureResolvedFilter,
  AdminInviteStatusFilter,
} from "../enums/admin.enums.js";

export interface AdminInvitesQuery extends PaginationInput {
  status?: AdminInviteStatusFilter;
  search?: string;
}

export interface AdminUsersQuery extends PaginationInput {
  excludeUserId?: string;
  search?: string;
  status?: UserStatus;
  role?: UserRoles;
  deactivatedByType?: UserDeactivationSource;
  capability?: UserCapabilities;
}

export interface AdminFailuresQuery extends PaginationInput {
  source?: OperationalFailureSource;
  severity?: OperationalFailureSeverity;
  resolved?: AdminFailureResolvedFilter;
  userId?: string;
  search?: string;
  dateFrom?: Date;
  dateTo?: Date;
}

export interface AdminRecurringHealthQuery extends PaginationInput {
  onlyFailing: boolean;
  search?: string;
}

export interface AdminAuditLogsQuery extends PaginationInput {
  action?: AdminAuditAction;
  targetType?: string;
  actorUserId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}

export interface CreateAdminAuditLogInput {
  id: string;
  actorUserId: string | null;
  action: AdminAuditAction;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
}

export interface DeactivateUserByAdminResult {
  status: "DEACTIVATED" | "NOT_FOUND" | "ALREADY_INACTIVE" | "LAST_ADMIN";
  user?: AdminUserDetailDto;
  revokedSessionsCount?: number;
}

export interface ReactivateUserByAdminResult {
  status: "REACTIVATED" | "NOT_FOUND" | "ALREADY_ACTIVE";
  user?: AdminUserDetailDto;
}

export interface IAdminRepository {
  getOverview(now: Date): Promise<AdminOverviewDto>;

  getSettings(): Promise<AdminSettingsDto>;
  setInviteOnlyEnabled(enabled: boolean, now: Date): Promise<AdminSettingsDto>;

  listInvites(
    query: AdminInvitesQuery,
    now: Date,
  ): Promise<{ items: AdminInviteItemDto[]; total: number }>;
  findInviteById(inviteId: string, now: Date): Promise<AdminInviteItemDto | null>;
  userExistsByEmail(normalizedEmail: string): Promise<boolean>;
  revokeInvite(
    inviteId: string,
    now: Date,
    resolvedNow: Date,
  ): Promise<
    | { status: "REVOKED"; invite: AdminInviteItemDto }
    | { status: "NOT_FOUND" }
    | { status: "NOT_PENDING" }
  >;

  listUsers(
    query: AdminUsersQuery,
  ): Promise<{ items: AdminUserListItemDto[]; total: number }>;
  findUserDetailById(userId: string): Promise<AdminUserDetailDto | null>;
  deactivateUserByAdmin(params: {
    targetUserId: string;
    actorUserId: string;
    reason: string | null;
    now: Date;
  }): Promise<DeactivateUserByAdminResult>;
  reactivateUserByAdmin(params: {
    targetUserId: string;
    now: Date;
  }): Promise<ReactivateUserByAdminResult>;
  revokeUserSessions(params: {
    targetUserId: string;
    now: Date;
  }): Promise<{ found: boolean; revokedCount: number }>;
  updateUserCapabilities(params: {
    targetUserId: string;
    capabilities: UserCapabilities[];
    now: Date;
  }): Promise<AdminUserDetailDto | null>;

  listFailures(
    query: AdminFailuresQuery,
  ): Promise<{ items: AdminFailureItemDto[]; total: number }>;
  findFailureById(failureId: string): Promise<AdminFailureItemDto | null>;
  resolveFailure(params: {
    failureId: string;
    actorUserId: string;
    note: string | null;
    now: Date;
  }): Promise<
    | { status: "RESOLVED"; failure: AdminFailureItemDto }
    | { status: "NOT_FOUND" }
    | { status: "ALREADY_RESOLVED" }
  >;
  reopenFailure(params: {
    failureId: string;
  }): Promise<
    | { status: "REOPENED"; failure: AdminFailureItemDto }
    | { status: "NOT_FOUND" }
    | { status: "ALREADY_OPEN" }
  >;

  listRecurringHealth(
    query: AdminRecurringHealthQuery,
  ): Promise<{ items: AdminRecurringHealthItemDto[]; total: number }>;

  listDefaultCategories(status?: CategoryStatus): Promise<AdminDefaultCategoryDto[]>;
  findDefaultCategoryById(categoryId: string): Promise<AdminDefaultCategoryDto | null>;
  defaultCategoryNameExists(
    normalizedName: string,
    excludeCategoryId?: string,
  ): Promise<boolean>;
  createDefaultCategory(params: {
    id: string;
    name: string;
    color: string | null;
    icon: string | null;
    now: Date;
  }): Promise<AdminDefaultCategoryDto>;
  updateDefaultCategory(params: {
    categoryId: string;
    name?: string;
    color?: string | null;
    icon?: string | null;
    now: Date;
  }): Promise<AdminDefaultCategoryDto | null>;
  updateDefaultCategoryStatus(params: {
    categoryId: string;
    status: CategoryStatus;
    now: Date;
  }): Promise<AdminDefaultCategoryDto | null>;

  createAuditLog(input: CreateAdminAuditLogInput): Promise<void>;
  listAuditLogs(
    query: AdminAuditLogsQuery,
  ): Promise<{ items: AdminAuditLogDto[]; total: number }>;
}
