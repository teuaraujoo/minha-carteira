import type { Prisma, PrismaClient } from "../../../../../generated/prisma/client.js";
import {
  AccessInviteStatus as PrismaAccessInviteStatus,
  AdminAuditAction as PrismaAdminAuditAction,
  CategoryStatus as PrismaCategoryStatus,
  OperationalFailureSeverity as PrismaOperationalFailureSeverity,
  OperationalFailureSource as PrismaOperationalFailureSource,
  RefreshTokenRevokeReason as PrismaRefreshTokenRevokeReason,
  UserCapability as PrismaUserCapability,
  UserDeactivationSource as PrismaUserDeactivationSource,
  UserRole as PrismaUserRole,
  UserStatus as PrismaUserStatus,
} from "../../../../../generated/prisma/enums.js";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import {
  RecurringFrequency,
  RecurringTransactionStatus,
} from "../../../recurring-transactions/domain/enums/recurring-transaction.enums.js";
import { formatUtcCivilDateKey } from "../../../recurring-transactions/domain/services/recurrence-schedule.calculator.js";
import {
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
  AdminUserSummaryDto,
} from "../../application/dto/admin.dto.js";
import {
  AdminAuditAction,
  AdminFailureResolvedFilter,
  AdminInviteStatusFilter,
} from "../../domain/enums/admin.enums.js";
import type {
  AdminAuditLogsQuery,
  AdminFailuresQuery,
  AdminInvitesQuery,
  AdminRecurringHealthQuery,
  AdminUsersQuery,
  CreateAdminAuditLogInput,
  DeactivateUserByAdminResult,
  IAdminRepository,
  ReactivateUserByAdminResult,
} from "../../domain/interfaces/admin-repository.interface.js";

const INVITE_ONLY_KEY = "invite_only_enabled";

const userSummarySelect = {
  id: true,
  username: true,
  name: true,
  email: true,
} as const;

interface UserSummaryRow {
  id: string;
  username: string;
  name: string;
  email: string;
}

function mapUserSummary(row: UserSummaryRow | null | undefined): AdminUserSummaryDto | null {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    email: row.email,
  };
}

function mapEffectiveInviteStatus(
  status: string,
  expiresAt: Date,
  now: Date,
): AdminInviteItemDto["effectiveStatus"] {
  if (status === "PENDING" && expiresAt.getTime() <= now.getTime()) {
    return "EXPIRED";
  }
  if (status === "USED" || status === "REVOKED" || status === "PENDING") {
    return status;
  }
  return "PENDING";
}

function mapInviteRecord(
  row: {
    id: string;
    email: string;
    status: string;
    expiresAt: Date;
    usedAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    invitedBy?: UserSummaryRow | null;
    usedBy?: UserSummaryRow | null;
  },
  now: Date,
): AdminInviteItemDto {
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    effectiveStatus: mapEffectiveInviteStatus(row.status, row.expiresAt, now),
    expiresAt: row.expiresAt.toISOString(),
    usedAt: row.usedAt ? row.usedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    invitedBy: mapUserSummary(row.invitedBy),
    usedBy: mapUserSummary(row.usedBy),
  };
}

function mapUserListItem(row: {
  id: string;
  username: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  capabilities: string[];
  deactivatedByType: string | null;
  deactivationReason: string | null;
  inactivatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): AdminUserListItemDto {
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role as UserRoles,
    status: row.status as UserStatus,
    capabilities: row.capabilities as UserCapabilities[],
    deactivatedByType: (row.deactivatedByType as UserDeactivationSource | null) ?? null,
    deactivationReason: row.deactivationReason ?? null,
    inactivatedAt: row.inactivatedAt ? row.inactivatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapFailureRecord(row: {
  id: string;
  source: string;
  severity: string;
  operation: string;
  userId: string | null;
  entityType: string | null;
  entityId: string | null;
  errorCode: string | null;
  errorMessage: string;
  metadata: unknown;
  resolvedAt: Date | null;
  resolvedByUserId: string | null;
  resolutionNote: string | null;
  createdAt: Date;
  user?: UserSummaryRow | null;
  resolvedBy?: UserSummaryRow | null;
}): AdminFailureItemDto {
  return {
    id: row.id,
    source: row.source as OperationalFailureSource,
    severity: row.severity as OperationalFailureSeverity,
    operation: row.operation,
    userId: row.userId,
    entityType: row.entityType,
    entityId: row.entityId,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    resolvedByUserId: row.resolvedByUserId,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt.toISOString(),
    user: mapUserSummary(row.user),
    resolvedBy: mapUserSummary(row.resolvedBy),
  };
}

function mapDefaultCategoryRecord(row: {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  isDefault: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  _count?: { transactions?: number };
}): AdminDefaultCategoryDto {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    isDefault: row.isDefault,
    status: row.status as CategoryStatus,
    transactionsCount: row._count?.transactions ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const userDetailInclude = {
  deactivatedBy: { select: userSummarySelect },
  onboarding: { select: { completedAt: true } },
  _count: {
    select: {
      accounts: true,
      transactions: { where: { deletedAt: null } },
      recurringTransactions: { where: { deletedAt: null } },
    },
  },
} as const;

export class PrismaAdminRepository implements IAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getOverview(now: Date): Promise<AdminOverviewDto> {
    const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      inactiveSelfUsers,
      suspendedByAdminUsers,
      newLast7Days,
      newLast30Days,
      onboardingCompletedCount,
      inviteOnlySetting,
      pendingInvites,
      usedInvites,
      expiredPendingInvites,
      openFailuresTotal,
      openFailuresLast24h,
      openFailuresGrouped,
      failingRecurringRulesCount,
      activeRecurringRulesCount,
      defaultTotal,
      defaultActive,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: PrismaUserStatus.ACTIVE } }),
      this.prisma.user.count({
        where: {
          status: PrismaUserStatus.INACTIVE,
          OR: [
            { deactivatedByType: PrismaUserDeactivationSource.SELF },
            { deactivatedByType: null },
          ],
        },
      }),
      this.prisma.user.count({
        where: {
          status: PrismaUserStatus.INACTIVE,
          deactivatedByType: PrismaUserDeactivationSource.ADMIN,
        },
      }),
      this.prisma.user.count({ where: { createdAt: { gte: last7Days } } }),
      this.prisma.user.count({ where: { createdAt: { gte: last30Days } } }),
      this.prisma.userOnboarding.count({ where: { completedAt: { not: null } } }),
      this.prisma.systemSetting.findUnique({ where: { key: INVITE_ONLY_KEY } }),
      this.prisma.accessInvite.count({
        where: { status: PrismaAccessInviteStatus.PENDING, expiresAt: { gt: now } },
      }),
      this.prisma.accessInvite.count({ where: { status: PrismaAccessInviteStatus.USED } }),
      this.prisma.accessInvite.count({
        where: { status: PrismaAccessInviteStatus.PENDING, expiresAt: { lte: now } },
      }),
      this.prisma.operationalFailure.count({ where: { resolvedAt: null } }),
      this.prisma.operationalFailure.count({
        where: { resolvedAt: null, createdAt: { gte: last24Hours } },
      }),
      this.prisma.operationalFailure.groupBy({
        by: ["source"],
        where: { resolvedAt: null },
        _count: { _all: true },
      }),
      this.prisma.recurringTransaction.count({
        where: { deletedAt: null, lastErrorAt: { not: null } },
      }),
      this.prisma.recurringTransaction.count({
        where: { deletedAt: null, status: "ACTIVE" },
      }),
      this.prisma.category.count({ where: { isDefault: true } }),
      this.prisma.category.count({
        where: { isDefault: true, status: PrismaCategoryStatus.ACTIVE },
      }),
    ]);

    const openFailuresBySource: Record<OperationalFailureSource, number> = {
      [OperationalFailureSource.EMAIL]: 0,
      [OperationalFailureSource.NOTIFICATION]: 0,
      [OperationalFailureSource.RECURRING_PROCESSING]: 0,
      [OperationalFailureSource.ACCOUNT_PURGE]: 0,
    };

    for (const row of openFailuresGrouped) {
      const sourceKey = row.source as OperationalFailureSource;
      if (sourceKey in openFailuresBySource) {
        openFailuresBySource[sourceKey] = row._count._all;
      }
    }

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactiveSelf: inactiveSelfUsers,
        suspendedByAdmin: suspendedByAdminUsers,
        newLast7Days,
        newLast30Days,
        onboardingCompletedCount,
      },
      access: {
        inviteOnlyEnabled: inviteOnlySetting?.value.trim().toLowerCase() === "true",
        pendingInvites,
        usedInvites,
        expiredPendingInvites,
      },
      health: {
        openFailuresTotal,
        openFailuresLast24h,
        openFailuresBySource,
        failingRecurringRulesCount,
        activeRecurringRulesCount,
      },
      categories: {
        defaultTotal,
        defaultActive,
      },
    };
  }

  async getSettings(): Promise<AdminSettingsDto> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: INVITE_ONLY_KEY },
    });
    return {
      inviteOnlyEnabled: setting?.value.trim().toLowerCase() === "true",
      updatedAt: setting?.updatedAt ? setting.updatedAt.toISOString() : null,
    };
  }

  async setInviteOnlyEnabled(enabled: boolean, now: Date): Promise<AdminSettingsDto> {
    const saved = await this.prisma.systemSetting.upsert({
      where: { key: INVITE_ONLY_KEY },
      update: { value: enabled ? "true" : "false", updatedAt: now },
      create: { key: INVITE_ONLY_KEY, value: enabled ? "true" : "false", updatedAt: now },
    });
    return {
      inviteOnlyEnabled: saved.value.trim().toLowerCase() === "true",
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  async listInvites(
    query: AdminInvitesQuery,
    now: Date,
  ): Promise<{ items: AdminInviteItemDto[]; total: number }> {
    const filters: Prisma.AccessInviteWhereInput[] = [];

    if (query.status === AdminInviteStatusFilter.PENDING) {
      filters.push({ status: PrismaAccessInviteStatus.PENDING, expiresAt: { gt: now } });
    } else if (query.status === AdminInviteStatusFilter.EXPIRED) {
      filters.push({ status: PrismaAccessInviteStatus.PENDING, expiresAt: { lte: now } });
    } else if (query.status === AdminInviteStatusFilter.USED) {
      filters.push({ status: PrismaAccessInviteStatus.USED });
    } else if (query.status === AdminInviteStatusFilter.REVOKED) {
      filters.push({ status: PrismaAccessInviteStatus.REVOKED });
    }

    if (query.search) {
      filters.push({
        email: { contains: query.search.trim().toLowerCase(), mode: "insensitive" },
      });
    }

    const where: Prisma.AccessInviteWhereInput = filters.length > 0 ? { AND: filters } : {};
    const [rows, total] = await Promise.all([
      this.prisma.accessInvite.findMany({
        where,
        include: {
          invitedBy: { select: userSummarySelect },
          usedBy: { select: userSummarySelect },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: query.offset,
        take: query.pageSize,
      }),
      this.prisma.accessInvite.count({ where }),
    ]);

    return {
      items: rows.map((row) => mapInviteRecord(row, now)),
      total,
    };
  }

  async findInviteById(inviteId: string, now: Date): Promise<AdminInviteItemDto | null> {
    const row = await this.prisma.accessInvite.findUnique({
      where: { id: inviteId },
      include: {
        invitedBy: { select: userSummarySelect },
        usedBy: { select: userSummarySelect },
      },
    });
    return row ? mapInviteRecord(row, now) : null;
  }

  async userExistsByEmail(normalizedEmail: string): Promise<boolean> {
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail.trim().toLowerCase() },
      select: { id: true },
    });
    return existing !== null;
  }

  async revokeInvite(
    inviteId: string,
    now: Date,
    resolvedNow: Date,
  ): Promise<
    | { status: "REVOKED"; invite: AdminInviteItemDto }
    | { status: "NOT_FOUND" }
    | { status: "NOT_PENDING" }
  > {
    const existing = await this.prisma.accessInvite.findUnique({
      where: { id: inviteId },
      select: { id: true, status: true },
    });
    if (!existing) {
      return { status: "NOT_FOUND" };
    }
    if (existing.status !== PrismaAccessInviteStatus.PENDING) {
      return { status: "NOT_PENDING" };
    }

    const updated = await this.prisma.accessInvite.updateMany({
      where: { id: inviteId, status: PrismaAccessInviteStatus.PENDING },
      data: {
        status: PrismaAccessInviteStatus.REVOKED,
        revokedAt: now,
        updatedAt: now,
      },
    });
    if (updated.count !== 1) {
      return { status: "NOT_PENDING" };
    }

    const reloaded = await this.findInviteById(inviteId, resolvedNow);
    return { status: "REVOKED", invite: reloaded! };
  }

  async listUsers(
    query: AdminUsersQuery,
  ): Promise<{ items: AdminUserListItemDto[]; total: number }> {
    const filters: Prisma.UserWhereInput[] = [];

    if (query.excludeUserId) {
      filters.push({ id: { not: query.excludeUserId } });
    }
    if (query.search) {
      const term = query.search.trim();
      filters.push({
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { email: { contains: term, mode: "insensitive" } },
          { username: { contains: term, mode: "insensitive" } },
        ],
      });
    }
    if (query.status) {
      filters.push({ status: PrismaUserStatus[query.status] });
    }
    if (query.role) {
      filters.push({ role: PrismaUserRole[query.role] });
    }
    if (query.deactivatedByType) {
      filters.push({
        deactivatedByType: PrismaUserDeactivationSource[query.deactivatedByType],
      });
    }
    if (query.capability) {
      filters.push({
        capabilities: { has: query.capability as PrismaUserCapability },
      });
    }

    const where: Prisma.UserWhereInput = filters.length > 0 ? { AND: filters } : {};

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          capabilities: true,
          deactivatedByType: true,
          deactivationReason: true,
          inactivatedAt: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: query.offset,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map(mapUserListItem),
      total,
    };
  }

  async findUserDetailById(userId: string): Promise<AdminUserDetailDto | null> {
    const now = new Date();
    const [row, activeSessionsCount] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        include: userDetailInclude,
      }),
      this.prisma.refreshToken.count({
        where: { userId, revokedAt: null, expiresAt: { gt: now } },
      }),
    ]);
    if (!row) return null;
    return this.mapUserDetail(row, activeSessionsCount);
  }

  async deactivateUserByAdmin(params: {
    targetUserId: string;
    actorUserId: string;
    reason: string | null;
    now: Date;
  }): Promise<DeactivateUserByAdminResult> {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: params.targetUserId },
        select: { id: true, role: true, status: true },
      });
      if (!target) {
        return { status: "NOT_FOUND" };
      }
      if (target.status !== PrismaUserStatus.ACTIVE) {
        return { status: "ALREADY_INACTIVE" };
      }

      if (target.role === PrismaUserRole.ADMIN) {
        if (typeof tx.$queryRaw === "function") {
          await tx.$queryRaw`
            SELECT id
            FROM users
            WHERE role = 'ADMIN'::"UserRole"
              AND status = 'ACTIVE'::"UserStatus"
            FOR UPDATE
          `;
        }
        const remainingAdmins = await tx.user.count({
          where: {
            role: PrismaUserRole.ADMIN,
            status: PrismaUserStatus.ACTIVE,
            id: { not: params.targetUserId },
          },
        });
        if (remainingAdmins === 0) {
          return { status: "LAST_ADMIN" };
        }
      }

      const updated = await tx.user.updateMany({
        where: { id: params.targetUserId, status: PrismaUserStatus.ACTIVE },
        data: {
          status: PrismaUserStatus.INACTIVE,
          inactivatedAt: params.now,
          deactivatedByType: PrismaUserDeactivationSource.ADMIN,
          deactivatedByUserId: params.actorUserId,
          deactivationReason: params.reason,
          updatedAt: params.now,
        },
      });
      if (updated.count !== 1) {
        return { status: "ALREADY_INACTIVE" };
      }

      const revoked = await tx.refreshToken.updateMany({
        where: { userId: params.targetUserId, revokedAt: null },
        data: {
          revokedAt: params.now,
          revokeReason: PrismaRefreshTokenRevokeReason.ADMINISTRATIVE_ACTION,
          updatedAt: params.now,
        },
      });

      const reloaded = await tx.user.findUnique({
        where: { id: params.targetUserId },
        include: userDetailInclude,
      });

      return {
        status: "DEACTIVATED",
        user: this.mapUserDetail(reloaded!, 0),
        revokedSessionsCount: revoked.count,
      };
    });
  }

  async reactivateUserByAdmin(params: {
    targetUserId: string;
    now: Date;
  }): Promise<ReactivateUserByAdminResult> {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: params.targetUserId },
        select: { id: true, status: true },
      });
      if (!target) {
        return { status: "NOT_FOUND" };
      }
      if (target.status === PrismaUserStatus.ACTIVE) {
        return { status: "ALREADY_ACTIVE" };
      }

      const updated = await tx.user.updateMany({
        where: { id: params.targetUserId, status: PrismaUserStatus.INACTIVE },
        data: {
          status: PrismaUserStatus.ACTIVE,
          inactivatedAt: null,
          deactivatedByType: null,
          deactivatedByUserId: null,
          deactivationReason: null,
          updatedAt: params.now,
        },
      });
      if (updated.count !== 1) {
        return { status: "ALREADY_ACTIVE" };
      }

      const [reloaded, activeSessionsCount] = await Promise.all([
        tx.user.findUnique({
          where: { id: params.targetUserId },
          include: userDetailInclude,
        }),
        tx.refreshToken.count({
          where: { userId: params.targetUserId, revokedAt: null, expiresAt: { gt: params.now } },
        }),
      ]);

      return {
        status: "REACTIVATED",
        user: this.mapUserDetail(reloaded!, activeSessionsCount),
      };
    });
  }

  async revokeUserSessions(params: {
    targetUserId: string;
    now: Date;
  }): Promise<{ found: boolean; revokedCount: number }> {
    const existing = await this.prisma.user.findUnique({
      where: { id: params.targetUserId },
      select: { id: true },
    });
    if (!existing) {
      return { found: false, revokedCount: 0 };
    }

    const revoked = await this.prisma.refreshToken.updateMany({
      where: { userId: params.targetUserId, revokedAt: null },
      data: {
        revokedAt: params.now,
        revokeReason: PrismaRefreshTokenRevokeReason.ADMINISTRATIVE_ACTION,
        updatedAt: params.now,
      },
    });
    return { found: true, revokedCount: revoked.count };
  }

  async updateUserCapabilities(params: {
    targetUserId: string;
    capabilities: UserCapabilities[];
    now: Date;
  }): Promise<AdminUserDetailDto | null> {
    const existing = await this.prisma.user.findUnique({
      where: { id: params.targetUserId },
      select: { id: true },
    });
    if (!existing) {
      return null;
    }

    await this.prisma.user.update({
      where: { id: params.targetUserId },
      data: {
        capabilities: params.capabilities as PrismaUserCapability[],
        updatedAt: params.now,
      },
    });

    return this.findUserDetailById(params.targetUserId);
  }

  async listFailures(
    query: AdminFailuresQuery,
  ): Promise<{ items: AdminFailureItemDto[]; total: number }> {
    const filters: Prisma.OperationalFailureWhereInput[] = [];

    if (query.source) {
      filters.push({ source: PrismaOperationalFailureSource[query.source] });
    }
    if (query.severity) {
      filters.push({ severity: PrismaOperationalFailureSeverity[query.severity] });
    }
    if (query.resolved === AdminFailureResolvedFilter.OPEN) {
      filters.push({ resolvedAt: null });
    } else if (query.resolved === AdminFailureResolvedFilter.RESOLVED) {
      filters.push({ resolvedAt: { not: null } });
    }
    if (query.userId) {
      filters.push({ userId: query.userId });
    }
    if (query.dateFrom || query.dateTo) {
      filters.push({
        createdAt: {
          ...(query.dateFrom ? { gte: query.dateFrom } : {}),
          ...(query.dateTo ? { lte: query.dateTo } : {}),
        },
      });
    }
    if (query.search) {
      const term = query.search.trim();
      filters.push({
        OR: [
          { operation: { contains: term, mode: "insensitive" } },
          { errorCode: { contains: term, mode: "insensitive" } },
          { errorMessage: { contains: term, mode: "insensitive" } },
          {
            user: {
              is: {
                OR: [
                  { name: { contains: term, mode: "insensitive" } },
                  { email: { contains: term, mode: "insensitive" } },
                ],
              },
            },
          },
        ],
      });
    }

    const where: Prisma.OperationalFailureWhereInput =
      filters.length > 0 ? { AND: filters } : {};

    const [rows, total] = await Promise.all([
      this.prisma.operationalFailure.findMany({
        where,
        include: {
          user: { select: userSummarySelect },
          resolvedBy: { select: userSummarySelect },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: query.offset,
        take: query.pageSize,
      }),
      this.prisma.operationalFailure.count({ where }),
    ]);

    return {
      items: rows.map(mapFailureRecord),
      total,
    };
  }

  async findFailureById(failureId: string): Promise<AdminFailureItemDto | null> {
    const row = await this.prisma.operationalFailure.findUnique({
      where: { id: failureId },
      include: {
        user: { select: userSummarySelect },
        resolvedBy: { select: userSummarySelect },
      },
    });
    return row ? mapFailureRecord(row) : null;
  }

  async resolveFailure(params: {
    failureId: string;
    actorUserId: string;
    note: string | null;
    now: Date;
  }): Promise<
    | { status: "RESOLVED"; failure: AdminFailureItemDto }
    | { status: "NOT_FOUND" }
    | { status: "ALREADY_RESOLVED" }
  > {
    const existing = await this.prisma.operationalFailure.findUnique({
      where: { id: params.failureId },
      select: { id: true, resolvedAt: true },
    });
    if (!existing) {
      return { status: "NOT_FOUND" };
    }
    if (existing.resolvedAt !== null) {
      return { status: "ALREADY_RESOLVED" };
    }

    const updated = await this.prisma.operationalFailure.updateMany({
      where: { id: params.failureId, resolvedAt: null },
      data: {
        resolvedAt: params.now,
        resolvedByUserId: params.actorUserId,
        resolutionNote: params.note,
      },
    });
    if (updated.count !== 1) {
      return { status: "ALREADY_RESOLVED" };
    }

    const reloaded = await this.findFailureById(params.failureId);
    return { status: "RESOLVED", failure: reloaded! };
  }

  async reopenFailure(params: {
    failureId: string;
  }): Promise<
    | { status: "REOPENED"; failure: AdminFailureItemDto }
    | { status: "NOT_FOUND" }
    | { status: "ALREADY_OPEN" }
  > {
    const existing = await this.prisma.operationalFailure.findUnique({
      where: { id: params.failureId },
      select: { id: true, resolvedAt: true },
    });
    if (!existing) {
      return { status: "NOT_FOUND" };
    }
    if (existing.resolvedAt === null) {
      return { status: "ALREADY_OPEN" };
    }

    const updated = await this.prisma.operationalFailure.updateMany({
      where: { id: params.failureId, resolvedAt: { not: null } },
      data: {
        resolvedAt: null,
        resolvedByUserId: null,
        resolutionNote: null,
      },
    });
    if (updated.count !== 1) {
      return { status: "ALREADY_OPEN" };
    }

    const reloaded = await this.findFailureById(params.failureId);
    return { status: "REOPENED", failure: reloaded! };
  }

  async listRecurringHealth(
    query: AdminRecurringHealthQuery,
  ): Promise<{ items: AdminRecurringHealthItemDto[]; total: number }> {
    const filters: Prisma.RecurringTransactionWhereInput[] = [{ deletedAt: null }];

    if (query.onlyFailing) {
      filters.push({ lastErrorAt: { not: null } });
    }
    if (query.search) {
      const term = query.search.trim();
      filters.push({
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          {
            user: {
              is: {
                OR: [
                  { name: { contains: term, mode: "insensitive" } },
                  { email: { contains: term, mode: "insensitive" } },
                  { username: { contains: term, mode: "insensitive" } },
                ],
              },
            },
          },
        ],
      });
    }

    const where: Prisma.RecurringTransactionWhereInput = { AND: filters };
    const [rows, total] = await Promise.all([
      this.prisma.recurringTransaction.findMany({
        where,
        select: {
          id: true,
          name: true,
          frequency: true,
          interval: true,
          status: true,
          nextRunDate: true,
          lastProcessedAt: true,
          lastErrorAt: true,
          lastErrorMessage: true,
          consecutiveFailures: true,
          user: { select: userSummarySelect },
        },
        orderBy: [
          { lastErrorAt: "desc" },
          { consecutiveFailures: "desc" },
          { updatedAt: "desc" },
        ],
        skip: query.offset,
        take: query.pageSize,
      }),
      this.prisma.recurringTransaction.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        frequency: row.frequency as RecurringFrequency,
        interval: row.interval,
        status: row.status as RecurringTransactionStatus,
        nextRunDate: formatUtcCivilDateKey(row.nextRunDate),
        lastProcessedAt: row.lastProcessedAt ? row.lastProcessedAt.toISOString() : null,
        lastErrorAt: row.lastErrorAt ? row.lastErrorAt.toISOString() : null,
        lastErrorMessage: row.lastErrorMessage,
        consecutiveFailures: row.consecutiveFailures,
        user: mapUserSummary(row.user)!,
      })),
      total,
    };
  }

  async listDefaultCategories(status?: CategoryStatus): Promise<AdminDefaultCategoryDto[]> {
    const rows = await this.prisma.category.findMany({
      where: {
        isDefault: true,
        ...(status ? { status: PrismaCategoryStatus[status] } : {}),
      },
      include: {
        _count: {
          select: {
            transactions: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
    });

    return rows.map(mapDefaultCategoryRecord);
  }

  async findDefaultCategoryById(categoryId: string): Promise<AdminDefaultCategoryDto | null> {
    const row = await this.prisma.category.findFirst({
      where: { id: categoryId, isDefault: true },
      include: {
        _count: {
          select: {
            transactions: { where: { deletedAt: null } },
          },
        },
      },
    });
    return row ? mapDefaultCategoryRecord(row) : null;
  }

  async defaultCategoryNameExists(
    normalizedName: string,
    excludeCategoryId?: string,
  ): Promise<boolean> {
    const found = await this.prisma.category.findFirst({
      where: {
        isDefault: true,
        name: { equals: normalizedName.trim(), mode: "insensitive" },
        ...(excludeCategoryId ? { id: { not: excludeCategoryId } } : {}),
      },
      select: { id: true },
    });
    return found !== null;
  }

  async createDefaultCategory(params: {
    id: string;
    name: string;
    color: string | null;
    icon: string | null;
    now: Date;
  }): Promise<AdminDefaultCategoryDto> {
    const created = await this.prisma.category.create({
      data: {
        id: params.id,
        userId: null,
        name: params.name,
        color: params.color,
        icon: params.icon,
        isDefault: true,
        status: PrismaCategoryStatus.ACTIVE,
        createdAt: params.now,
        updatedAt: params.now,
      },
      include: {
        _count: {
          select: {
            transactions: { where: { deletedAt: null } },
          },
        },
      },
    });
    return mapDefaultCategoryRecord(created);
  }

  async updateDefaultCategory(params: {
    categoryId: string;
    name?: string;
    color?: string | null;
    icon?: string | null;
    now: Date;
  }): Promise<AdminDefaultCategoryDto | null> {
    const existing = await this.prisma.category.findFirst({
      where: { id: params.categoryId, isDefault: true },
      select: { id: true },
    });
    if (!existing) {
      return null;
    }

    const updated = await this.prisma.category.update({
      where: { id: params.categoryId },
      data: {
        ...(params.name !== undefined ? { name: params.name } : {}),
        ...(params.color !== undefined ? { color: params.color } : {}),
        ...(params.icon !== undefined ? { icon: params.icon } : {}),
        updatedAt: params.now,
      },
      include: {
        _count: {
          select: {
            transactions: { where: { deletedAt: null } },
          },
        },
      },
    });
    return mapDefaultCategoryRecord(updated);
  }

  async updateDefaultCategoryStatus(params: {
    categoryId: string;
    status: CategoryStatus;
    now: Date;
  }): Promise<AdminDefaultCategoryDto | null> {
    const existing = await this.prisma.category.findFirst({
      where: { id: params.categoryId, isDefault: true },
      select: { id: true },
    });
    if (!existing) {
      return null;
    }

    const updated = await this.prisma.category.update({
      where: { id: params.categoryId },
      data: {
        status: PrismaCategoryStatus[params.status],
        updatedAt: params.now,
      },
      include: {
        _count: {
          select: {
            transactions: { where: { deletedAt: null } },
          },
        },
      },
    });
    return mapDefaultCategoryRecord(updated);
  }

  async createAuditLog(input: CreateAdminAuditLogInput): Promise<void> {
    await this.prisma.adminAuditLog.create({
      data: {
        id: input.id,
        actorUserId: input.actorUserId,
        action: PrismaAdminAuditAction[input.action],
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        metadata:
          input.metadata !== null
            ? (input.metadata as Prisma.InputJsonValue)
            : null,
        ipAddress: input.ipAddress,
      } as Prisma.AdminAuditLogUncheckedCreateInput,
    });
  }

  async listAuditLogs(
    query: AdminAuditLogsQuery,
  ): Promise<{ items: AdminAuditLogDto[]; total: number }> {
    const filters: Prisma.AdminAuditLogWhereInput[] = [];

    if (query.action) {
      filters.push({ action: PrismaAdminAuditAction[query.action] });
    }
    if (query.targetType) {
      filters.push({ targetType: query.targetType.trim() });
    }
    if (query.actorUserId) {
      filters.push({ actorUserId: query.actorUserId });
    }
    if (query.dateFrom || query.dateTo) {
      filters.push({
        createdAt: {
          ...(query.dateFrom ? { gte: query.dateFrom } : {}),
          ...(query.dateTo ? { lte: query.dateTo } : {}),
        },
      });
    }

    const where: Prisma.AdminAuditLogWhereInput =
      filters.length > 0 ? { AND: filters } : {};

    const [rows, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({
        where,
        include: { actorUser: { select: userSummarySelect } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: query.offset,
        take: query.pageSize,
      }),
      this.prisma.adminAuditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        action: row.action as AdminAuditAction,
        targetType: row.targetType,
        targetId: row.targetId,
        reason: row.reason,
        metadata:
          row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
            ? (row.metadata as Record<string, unknown>)
            : null,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt.toISOString(),
        actor: mapUserSummary(row.actorUser),
      })),
      total,
    };
  }

  private mapUserDetail(
    row: {
      id: string;
      username: string;
      name: string;
      email: string;
      phone: string;
      role: string;
      status: string;
      capabilities: string[];
      deactivatedByType: string | null;
      deactivationReason: string | null;
      inactivatedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      deactivatedBy?: UserSummaryRow | null;
      onboarding?: { completedAt: Date | null } | null;
      _count?: {
        accounts?: number;
        transactions?: number;
        recurringTransactions?: number;
      };
    },
    activeSessionsCount: number,
  ): AdminUserDetailDto {
    return {
      ...mapUserListItem(row),
      profileImage: null,
      deactivatedBy: mapUserSummary(row.deactivatedBy),
      onboardingCompletedAt: row.onboarding?.completedAt
        ? row.onboarding.completedAt.toISOString()
        : null,
      activeSessionsCount,
      counts: {
        accounts: row._count?.accounts ?? 0,
        transactions: row._count?.transactions ?? 0,
        recurringTransactions: row._count?.recurringTransactions ?? 0,
      },
    };
  }
}
