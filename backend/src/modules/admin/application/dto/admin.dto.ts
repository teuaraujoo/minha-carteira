import type {
  OperationalFailureSeverity,
  OperationalFailureSource,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import type { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { RecurringFrequency, RecurringTransactionStatus } from "../../../recurring-transactions/domain/enums/recurring-transaction.enums.js";
import type {
  UserCapabilities,
  UserDeactivationSource,
  UserRoles,
  UserStatus,
} from "../../../users/domain/enums/users.enums.js";
import type { AdminAuditAction } from "../../domain/enums/admin.enums.js";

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
    openFailuresBySource: Record<OperationalFailureSource, number>;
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

export interface AdminInviteItemDto {
  id: string;
  email: string;
  status: string;
  effectiveStatus: "PENDING" | "USED" | "REVOKED" | "EXPIRED";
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
  role: UserRoles;
  status: UserStatus;
  capabilities: UserCapabilities[];
  deactivatedByType: UserDeactivationSource | null;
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
  source: OperationalFailureSource;
  severity: OperationalFailureSeverity;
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
  frequency: RecurringFrequency;
  interval: number;
  status: RecurringTransactionStatus;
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
  status: CategoryStatus;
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

export interface AdminActionRequestContext {
  actorUserId: string;
  ipAddress: string | null;
}
