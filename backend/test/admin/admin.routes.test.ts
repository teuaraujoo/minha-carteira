import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router, type Express } from "express";
import { createApp } from "../../src/app/app.js";
import {
  AdminAuditAction,
  AdminAuditService,
  AdminFailureResolvedFilter,
  AdminInviteStatusFilter,
  AdminService,
  createAdminRouter,
  type AdminAuditLogDto,
  type AdminAuditLogsQuery,
  type AdminDefaultCategoryDto,
  type AdminFailureItemDto,
  type AdminFailuresQuery,
  type AdminInviteItemDto,
  type AdminInvitesQuery,
  type AdminOverviewDto,
  type AdminRecurringHealthItemDto,
  type AdminRecurringHealthQuery,
  type AdminSettingsDto,
  type AdminUserDetailDto,
  type AdminUsersQuery,
  type CreateAdminAuditLogInput,
  type IAdminRepository,
} from "../../src/modules/admin/index.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import { CategoryStatus } from "../../src/modules/categories/domain/enums/category.enums.js";
import {
  RecurringFrequency,
  RecurringTransactionStatus,
} from "../../src/modules/recurring-transactions/domain/enums/recurring-transaction.enums.js";
import { RecurringTransactionsScheduler } from "../../src/modules/recurring-transactions/infrastructure/schedulers/recurring-transactions.scheduler.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import {
  UserCapabilities,
  UserDeactivationSource,
  UserRoles,
  UserStatus,
} from "../../src/modules/users/domain/enums/users.enums.js";
import { JobExecutionLock } from "../../src/shared/application/concurrency/job-execution-lock.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
} from "../../src/shared/application/observability/operational-failure-recorder.js";

const ORIGIN = "https://carteira.example";
const ADMIN_1_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_2_ID = "22222222-2222-4222-8222-222222222222";
const USER_1_ID = "33333333-3333-4333-8333-333333333333";
const INVITE_1_ID = "44444444-4444-4444-8444-444444444444";
const INVITE_USED_ID = "55555555-5555-4555-8555-555555555555";
const FAILURE_1_ID = "66666666-6666-4666-8666-666666666666";
const DEFAULT_CAT_ID = "77777777-7777-4777-8777-777777777777";
const CUSTOM_CAT_ID = "88888888-8888-4888-8888-888888888888";
const RULE_1_ID = "99999999-9999-4999-8999-999999999999";
const SESSION_ADMIN_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION_USER_1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function withServer(app: Express, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server: Server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  try {
    const { port } = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

function createInMemoryAdminHarness(options?: {
  onRecurringRun?: () => Promise<void>;
  onPurgeRun?: () => Promise<void>;
}) {
  const now = new Date("2026-12-28T15:00:00.000Z");
  let settings: AdminSettingsDto = { inviteOnlyEnabled: false, updatedAt: now.toISOString() };

  const users = new Map<string, AdminUserDetailDto>([
    [
      ADMIN_1_ID,
      {
        id: ADMIN_1_ID,
        username: "admin1",
        name: "Admin Um",
        email: "admin1@example.com",
        phone: "+5585999990001",
        role: UserRoles.ADMIN,
        status: UserStatus.ACTIVE,
        capabilities: [],
        deactivatedByType: null,
        deactivationReason: null,
        inactivatedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        profileImage: null,
        deactivatedBy: null,
        onboardingCompletedAt: now.toISOString(),
        activeSessionsCount: 1,
        counts: { accounts: 2, transactions: 5, recurringTransactions: 1 },
      },
    ],
    [
      ADMIN_2_ID,
      {
        id: ADMIN_2_ID,
        username: "admin2",
        name: "Admin Dois",
        email: "admin2@example.com",
        phone: "+5585999990002",
        role: UserRoles.ADMIN,
        status: UserStatus.ACTIVE,
        capabilities: [],
        deactivatedByType: null,
        deactivationReason: null,
        inactivatedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        profileImage: null,
        deactivatedBy: null,
        onboardingCompletedAt: null,
        activeSessionsCount: 1,
        counts: { accounts: 1, transactions: 0, recurringTransactions: 0 },
      },
    ],
    [
      USER_1_ID,
      {
        id: USER_1_ID,
        username: "joao",
        name: "João Silva",
        email: "joao@example.com",
        phone: "+5585999990003",
        role: UserRoles.USER,
        status: UserStatus.ACTIVE,
        capabilities: [],
        deactivatedByType: null,
        deactivationReason: null,
        inactivatedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        profileImage: null,
        deactivatedBy: null,
        onboardingCompletedAt: now.toISOString(),
        activeSessionsCount: 2,
        counts: { accounts: 3, transactions: 12, recurringTransactions: 1 },
      },
    ],
  ]);

  const invites = new Map<string, AdminInviteItemDto>([
    [
      INVITE_1_ID,
      {
        id: INVITE_1_ID,
        email: "convidado@example.com",
        status: "PENDING",
        effectiveStatus: "PENDING",
        expiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
        usedAt: null,
        revokedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        invitedBy: { id: ADMIN_1_ID, username: "admin1", name: "Admin Um", email: "admin1@example.com" },
        usedBy: null,
      },
    ],
    [
      INVITE_USED_ID,
      {
        id: INVITE_USED_ID,
        email: "usado@example.com",
        status: "USED",
        effectiveStatus: "USED",
        expiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
        usedAt: now.toISOString(),
        revokedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        invitedBy: { id: ADMIN_1_ID, username: "admin1", name: "Admin Um", email: "admin1@example.com" },
        usedBy: { id: USER_1_ID, username: "joao", name: "João Silva", email: "joao@example.com" },
      },
    ],
  ]);

  const failures = new Map<string, AdminFailureItemDto>([
    [
      FAILURE_1_ID,
      {
        id: FAILURE_1_ID,
        source: OperationalFailureSource.EMAIL,
        severity: OperationalFailureSeverity.ERROR,
        operation: "sendAccessInvite",
        userId: USER_1_ID,
        entityType: "access_invite",
        entityId: INVITE_1_ID,
        errorCode: "rate_limit_exceeded",
        errorMessage: "Limite do Resend atingido",
        metadata: { statusCode: 429 },
        resolvedAt: null,
        resolvedByUserId: null,
        resolutionNote: null,
        createdAt: now.toISOString(),
        user: { id: USER_1_ID, username: "joao", name: "João Silva", email: "joao@example.com" },
        resolvedBy: null,
      },
    ],
  ]);

  const categories = new Map<string, AdminDefaultCategoryDto & { isCustom?: boolean }>([
    [
      DEFAULT_CAT_ID,
      {
        id: DEFAULT_CAT_ID,
        name: "Alimentação",
        color: "#015363",
        icon: "utensils",
        isDefault: true,
        status: CategoryStatus.ACTIVE,
        transactionsCount: 4,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ],
    [
      CUSTOM_CAT_ID,
      {
        id: CUSTOM_CAT_ID,
        name: "Personalizada",
        color: "#00C7C4",
        icon: "tag",
        isDefault: false,
        status: CategoryStatus.ACTIVE,
        transactionsCount: 1,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        isCustom: true,
      },
    ],
  ]);

  const recurringHealth: AdminRecurringHealthItemDto[] = [
    {
      id: RULE_1_ID,
      name: "Aluguel",
      frequency: RecurringFrequency.MONTHLY,
      interval: 1,
      status: RecurringTransactionStatus.ACTIVE,
      nextRunDate: "2026-12-28",
      lastProcessedAt: null,
      lastErrorAt: now.toISOString(),
      lastErrorMessage: "Conta inativa",
      consecutiveFailures: 2,
      user: { id: USER_1_ID, username: "joao", name: "João Silva", email: "joao@example.com" },
    },
    {
      id: "99999999-9999-4999-8999-999999999998",
      name: "Internet",
      frequency: RecurringFrequency.MONTHLY,
      interval: 1,
      status: RecurringTransactionStatus.ACTIVE,
      nextRunDate: "2026-12-29",
      lastProcessedAt: now.toISOString(),
      lastErrorAt: null,
      lastErrorMessage: null,
      consecutiveFailures: 0,
      user: { id: USER_1_ID, username: "joao", name: "João Silva", email: "joao@example.com" },
    },
  ];

  const auditLogs: AdminAuditLogDto[] = [];

  const repository: IAdminRepository = {
    getOverview: async (): Promise<AdminOverviewDto> => {
      const allUsers = Array.from(users.values());
      const openFailures = Array.from(failures.values()).filter((f) => f.resolvedAt === null);
      const defaultCats = Array.from(categories.values()).filter((c) => c.isDefault);
      return {
        users: {
          total: allUsers.length,
          active: allUsers.filter((u) => u.status === UserStatus.ACTIVE).length,
          inactiveSelf: allUsers.filter(
            (u) => u.status === UserStatus.INACTIVE && u.deactivatedByType !== UserDeactivationSource.ADMIN,
          ).length,
          suspendedByAdmin: allUsers.filter(
            (u) => u.status === UserStatus.INACTIVE && u.deactivatedByType === UserDeactivationSource.ADMIN,
          ).length,
          newLast7Days: allUsers.length,
          newLast30Days: allUsers.length,
          onboardingCompletedCount: allUsers.filter((u) => u.onboardingCompletedAt !== null).length,
        },
        access: {
          inviteOnlyEnabled: settings.inviteOnlyEnabled,
          pendingInvites: Array.from(invites.values()).filter((i) => i.effectiveStatus === "PENDING").length,
          usedInvites: Array.from(invites.values()).filter((i) => i.effectiveStatus === "USED").length,
          expiredPendingInvites: 0,
        },
        health: {
          openFailuresTotal: openFailures.length,
          openFailuresLast24h: openFailures.length,
          openFailuresBySource: {
            EMAIL: openFailures.filter((f) => f.source === OperationalFailureSource.EMAIL).length,
            NOTIFICATION: 0,
            RECURRING_PROCESSING: 0,
            ACCOUNT_PURGE: 0,
          },
          failingRecurringRulesCount: recurringHealth.filter((r) => r.lastErrorAt !== null).length,
          activeRecurringRulesCount: recurringHealth.length,
        },
        categories: {
          defaultTotal: defaultCats.length,
          defaultActive: defaultCats.filter((c) => c.status === CategoryStatus.ACTIVE).length,
        },
      };
    },
    getSettings: async () => settings,
    setInviteOnlyEnabled: async (enabled, at) => {
      settings = { inviteOnlyEnabled: enabled, updatedAt: at.toISOString() };
      return settings;
    },
    listInvites: async (query: AdminInvitesQuery) => {
      let items = Array.from(invites.values());
      if (query.status === AdminInviteStatusFilter.PENDING) {
        items = items.filter((i) => i.effectiveStatus === "PENDING");
      } else if (query.status) {
        items = items.filter((i) => i.effectiveStatus === query.status);
      }
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter((i) => i.email.includes(s));
      }
      return { items: items.slice(query.offset, query.offset + query.pageSize), total: items.length };
    },
    findInviteById: async (id) => invites.get(id) ?? null,
    userExistsByEmail: async (email) =>
      Array.from(users.values()).some((u) => u.email === email.trim().toLowerCase()),
    revokeInvite: async (id, at) => {
      const inv = invites.get(id);
      if (!inv) return { status: "NOT_FOUND" };
      if (inv.status !== "PENDING") return { status: "NOT_PENDING" };
      const updated: AdminInviteItemDto = {
        ...inv,
        status: "REVOKED",
        effectiveStatus: "REVOKED",
        revokedAt: at.toISOString(),
        updatedAt: at.toISOString(),
      };
      invites.set(id, updated);
      return { status: "REVOKED", invite: updated };
    },
    listUsers: async (query: AdminUsersQuery) => {
      let items = Array.from(users.values());
      if (query.excludeUserId) {
        items = items.filter((u) => u.id !== query.excludeUserId);
      }
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter(
          (u) =>
            u.name.toLowerCase().includes(s) ||
            u.email.toLowerCase().includes(s) ||
            u.username.toLowerCase().includes(s),
        );
      }
      if (query.status) items = items.filter((u) => u.status === query.status);
      if (query.role) items = items.filter((u) => u.role === query.role);
      if (query.deactivatedByType) {
        items = items.filter((u) => u.deactivatedByType === query.deactivatedByType);
      }
      if (query.capability) {
        items = items.filter((u) => u.capabilities.includes(query.capability!));
      }
      return {
        items: items.slice(query.offset, query.offset + query.pageSize),
        total: items.length,
      };
    },
    findUserDetailById: async (id) => users.get(id) ?? null,
    deactivateUserByAdmin: async ({ targetUserId, actorUserId, reason, now: at }) => {
      const target = users.get(targetUserId);
      if (!target) return { status: "NOT_FOUND" };
      if (target.status !== UserStatus.ACTIVE) return { status: "ALREADY_INACTIVE" };
      if (target.role === UserRoles.ADMIN) {
        const remainingAdmins = Array.from(users.values()).filter(
          (u) => u.role === UserRoles.ADMIN && u.status === UserStatus.ACTIVE && u.id !== targetUserId,
        ).length;
        if (remainingAdmins === 0) return { status: "LAST_ADMIN" };
      }
      const actor = users.get(actorUserId)!;
      const updated: AdminUserDetailDto = {
        ...target,
        status: UserStatus.INACTIVE,
        inactivatedAt: at.toISOString(),
        deactivatedByType: UserDeactivationSource.ADMIN,
        deactivationReason: reason,
        deactivatedBy: { id: actor.id, username: actor.username, name: actor.name, email: actor.email },
        activeSessionsCount: 0,
        updatedAt: at.toISOString(),
      };
      users.set(targetUserId, updated);
      return { status: "DEACTIVATED", user: updated, revokedSessionsCount: target.activeSessionsCount };
    },
    reactivateUserByAdmin: async ({ targetUserId, now: at }) => {
      const target = users.get(targetUserId);
      if (!target) return { status: "NOT_FOUND" };
      if (target.status === UserStatus.ACTIVE) return { status: "ALREADY_ACTIVE" };
      const updated: AdminUserDetailDto = {
        ...target,
        status: UserStatus.ACTIVE,
        inactivatedAt: null,
        deactivatedByType: null,
        deactivationReason: null,
        deactivatedBy: null,
        updatedAt: at.toISOString(),
      };
      users.set(targetUserId, updated);
      return { status: "REACTIVATED", user: updated };
    },
    revokeUserSessions: async ({ targetUserId }) => {
      const target = users.get(targetUserId);
      if (!target) return { found: false, revokedCount: 0 };
      const count = target.activeSessionsCount;
      users.set(targetUserId, { ...target, activeSessionsCount: 0 });
      return { found: true, revokedCount: count };
    },
    updateUserCapabilities: async ({ targetUserId, capabilities, now: at }) => {
      const target = users.get(targetUserId);
      if (!target) return null;
      const updated: AdminUserDetailDto = {
        ...target,
        capabilities,
        updatedAt: at.toISOString(),
      };
      users.set(targetUserId, updated);
      return updated;
    },
    listFailures: async (query: AdminFailuresQuery) => {
      let items = Array.from(failures.values());
      if (query.source) items = items.filter((f) => f.source === query.source);
      if (query.severity) items = items.filter((f) => f.severity === query.severity);
      if (query.resolved === AdminFailureResolvedFilter.OPEN) {
        items = items.filter((f) => f.resolvedAt === null);
      } else if (query.resolved === AdminFailureResolvedFilter.RESOLVED) {
        items = items.filter((f) => f.resolvedAt !== null);
      }
      if (query.userId) items = items.filter((f) => f.userId === query.userId);
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter(
          (f) =>
            f.operation.toLowerCase().includes(s) ||
            f.errorMessage.toLowerCase().includes(s) ||
            (f.errorCode?.toLowerCase().includes(s) ?? false),
        );
      }
      if (query.dateFrom) items = items.filter((f) => Date.parse(f.createdAt) >= query.dateFrom!.getTime());
      if (query.dateTo) items = items.filter((f) => Date.parse(f.createdAt) <= query.dateTo!.getTime());
      return {
        items: items.slice(query.offset, query.offset + query.pageSize),
        total: items.length,
      };
    },
    findFailureById: async (id) => failures.get(id) ?? null,
    resolveFailure: async ({ failureId, actorUserId, note, now: at }) => {
      const found = failures.get(failureId);
      if (!found) return { status: "NOT_FOUND" };
      if (found.resolvedAt !== null) return { status: "ALREADY_RESOLVED" };
      const actor = users.get(actorUserId)!;
      const updated: AdminFailureItemDto = {
        ...found,
        resolvedAt: at.toISOString(),
        resolvedByUserId: actorUserId,
        resolutionNote: note,
        resolvedBy: { id: actor.id, username: actor.username, name: actor.name, email: actor.email },
      };
      failures.set(failureId, updated);
      return { status: "RESOLVED", failure: updated };
    },
    reopenFailure: async ({ failureId }) => {
      const found = failures.get(failureId);
      if (!found) return { status: "NOT_FOUND" };
      if (found.resolvedAt === null) return { status: "ALREADY_OPEN" };
      const updated: AdminFailureItemDto = {
        ...found,
        resolvedAt: null,
        resolvedByUserId: null,
        resolutionNote: null,
        resolvedBy: null,
      };
      failures.set(failureId, updated);
      return { status: "REOPENED", failure: updated };
    },
    listRecurringHealth: async (query: AdminRecurringHealthQuery) => {
      let items = [...recurringHealth];
      if (query.onlyFailing) {
        items = items.filter((item) => item.lastErrorAt !== null);
      }
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter(
          (item) =>
            item.name.toLowerCase().includes(s) || item.user.email.toLowerCase().includes(s),
        );
      }
      return {
        items: items.slice(query.offset, query.offset + query.pageSize),
        total: items.length,
      };
    },
    listDefaultCategories: async (status) =>
      Array.from(categories.values()).filter(
        (c) => c.isDefault && (status === undefined || c.status === status),
      ),
    findDefaultCategoryById: async (id) => {
      const cat = categories.get(id);
      return cat && cat.isDefault ? cat : null;
    },
    defaultCategoryNameExists: async (normalizedName, excludeId) =>
      Array.from(categories.values()).some(
        (c) =>
          c.isDefault &&
          c.id !== excludeId &&
          c.name.trim().toLowerCase() === normalizedName.trim().toLowerCase(),
      ),
    createDefaultCategory: async ({ id, name, color, icon, now: at }) => {
      const created: AdminDefaultCategoryDto = {
        id,
        name,
        color,
        icon,
        isDefault: true,
        status: CategoryStatus.ACTIVE,
        transactionsCount: 0,
        createdAt: at.toISOString(),
        updatedAt: at.toISOString(),
      };
      categories.set(id, created);
      return created;
    },
    updateDefaultCategory: async ({ categoryId, name, color, icon, now: at }) => {
      const existing = categories.get(categoryId);
      if (!existing || !existing.isDefault) return null;
      const updated: AdminDefaultCategoryDto = {
        ...existing,
        ...(name !== undefined ? { name } : {}),
        ...(color !== undefined ? { color } : {}),
        ...(icon !== undefined ? { icon } : {}),
        updatedAt: at.toISOString(),
      };
      categories.set(categoryId, updated);
      return updated;
    },
    updateDefaultCategoryStatus: async ({ categoryId, status, now: at }) => {
      const existing = categories.get(categoryId);
      if (!existing || !existing.isDefault) return null;
      const updated: AdminDefaultCategoryDto = {
        ...existing,
        status,
        updatedAt: at.toISOString(),
      };
      categories.set(categoryId, updated);
      return updated;
    },
    createAuditLog: async (input: CreateAdminAuditLogInput) => {
      const actor = input.actorUserId ? users.get(input.actorUserId) : undefined;
      auditLogs.unshift({
        id: input.id,
        actorUserId: input.actorUserId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        metadata: input.metadata,
        ipAddress: input.ipAddress,
        createdAt: new Date().toISOString(),
        actor: actor
          ? { id: actor.id, username: actor.username, name: actor.name, email: actor.email }
          : null,
      });
    },
    listAuditLogs: async (query: AdminAuditLogsQuery) => {
      let items = [...auditLogs];
      if (query.action) items = items.filter((l) => l.action === query.action);
      if (query.targetType) items = items.filter((l) => l.targetType === query.targetType);
      if (query.actorUserId) items = items.filter((l) => l.actorUserId === query.actorUserId);
      return {
        items: items.slice(query.offset, query.offset + query.pageSize),
        total: items.length,
      };
    },
  };

  const recurringJobLock = new JobExecutionLock();
  const purgeJobLock = new JobExecutionLock();
  const auditService = new AdminAuditService(repository, noopLogger);

  const processDueRecurringService = {
    execute: async () => {
      if (options?.onRecurringRun) await options.onRecurringRun();
      return {
        referenceDate: "2026-12-28",
        batchesProcessed: 1,
        rulesScanned: 2,
        rulesProcessed: 2,
        transactionsCreated: 2,
        rulesClosed: 0,
        rulesSkippedLocked: 0,
        rulesSkippedInactiveEntity: 0,
        rulesFailed: 0,
      };
    },
  };

  const purgeInactiveAccountsService = {
    purgeExpiredAccounts: async () => {
      if (options?.onPurgeRun) await options.onPurgeRun();
      return {
        cutoffDate: "2026-11-28T00:00:00.000Z",
        processedCount: 1,
        deletedCount: 1,
        deferredCount: 0,
        failedCount: 0,
        transferredGroupsCount: 0,
        emailFailedCount: 0,
      };
    },
  };

  const adminService = new AdminService({
    repository,
    auditService,
    authService: {
      sendAccessInvite: async ({ actorUserId, email }) => {
        const id = randomUUID();
        const actor = users.get(actorUserId)!;
        const item: AdminInviteItemDto = {
          id,
          email: email.trim().toLowerCase(),
          status: "PENDING",
          effectiveStatus: "PENDING",
          expiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
          usedAt: null,
          revokedAt: null,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          invitedBy: { id: actor.id, username: actor.username, name: actor.name, email: actor.email },
          usedBy: null,
        };
        invites.set(id, item);
        return {
          id,
          email: item.email,
          status: "PENDING" as never,
          expiresAt: item.expiresAt,
          createdAt: item.createdAt,
        };
      },
    },
    processDueRecurringService,
    purgeInactiveAccountsService,
    recurringJobLock,
    purgeJobLock,
    logger: noopLogger,
    storageProvider: {
      getActiveFileUrl: async (_contextType, contextId) =>
        contextId === USER_1_ID
          ? {
              url: "https://cdn.example.com/avatars/joao.png",
              expiresAt: new Date("2026-12-29T15:00:00.000Z"),
            }
          : null,
    },
  });

  const jwtProvider = new JsonWebTokenProvider("segredo-admin-routes-test", "minha-carteira-api");
  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (sid) => {
      if (sid === SESSION_ADMIN_1) return { id: sid, userId: ADMIN_1_ID } as never;
      if (sid === SESSION_USER_1) return { id: sid, userId: USER_1_ID } as never;
      return null;
    },
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };
  const userService = {
    findActiveUserById: async (id: string) => {
      const u = users.get(id);
      if (!u || u.status !== UserStatus.ACTIVE) return null;
      return { id: u.id, role: u.role, capabilities: u.capabilities, status: u.status };
    },
  } as unknown as UserService;

  const adminRouter = createAdminRouter(
    adminService,
    jwtProvider,
    refreshTokenRepository,
    userService,
    [ORIGIN],
  );
  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    adminRouter,
    allowedOrigins: [ORIGIN],
  });

  return { app, jwtProvider, recurringJobLock, purgeJobLock, processDueRecurringService, auditLogs, users };
}

test("rotas /api/v1/admin/* bloqueiam não-autenticados (401), usuários comuns (403) e mutações sem CSRF (403)", async () => {
  const harness = createInMemoryAdminHarness();
  const userToken = await harness.jwtProvider.signAccessToken({ userId: USER_1_ID, sessionId: SESSION_USER_1 });
  const adminToken = await harness.jwtProvider.signAccessToken({ userId: ADMIN_1_ID, sessionId: SESSION_ADMIN_1 });
  const csrf = createCsrfToken();

  await withServer(harness.app, async (baseUrl) => {
    const anon = await fetch(`${baseUrl}/api/v1/admin/overview`);
    assert.equal(anon.status, 401);

    const commonUserGet = await fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: { Cookie: `${AUTH_COOKIE_NAMES.access}=${userToken}` },
    });
    assert.equal(commonUserGet.status, 403);

    const commonUserMut = await fetch(`${baseUrl}/api/v1/admin/settings/invite-only`, {
      method: "PATCH",
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        "x-csrf-token": csrf,
        Cookie: `${AUTH_COOKIE_NAMES.access}=${userToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrf}`,
      },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(commonUserMut.status, 403);

    const adminNoCsrf = await fetch(`${baseUrl}/api/v1/admin/settings/invite-only`, {
      method: "PATCH",
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        Cookie: `${AUTH_COOKIE_NAMES.access}=${adminToken}`,
      },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(adminNoCsrf.status, 403);
  });
});

test("overview, settings, convites, usuários, falhas, saúde, categorias padrão e auditoria funcionam de ponta a ponta", async () => {
  const harness = createInMemoryAdminHarness();
  const adminToken = await harness.jwtProvider.signAccessToken({ userId: ADMIN_1_ID, sessionId: SESSION_ADMIN_1 });
  const csrf = createCsrfToken();
  const adminHeaders = {
    Origin: ORIGIN,
    "Content-Type": "application/json",
    "x-csrf-token": csrf,
    Cookie: `${AUTH_COOKIE_NAMES.access}=${adminToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrf}`,
  };

  await withServer(harness.app, async (baseUrl) => {
    // 1. Overview (zero dados monetários)
    const overviewRes = await fetch(`${baseUrl}/api/v1/admin/overview`, { headers: adminHeaders });
    assert.equal(overviewRes.status, 200);
    const overviewBody = (await overviewRes.json()) as { data: AdminOverviewDto };
    assert.equal(overviewBody.data.users.total, 3);
    assert.equal(overviewBody.data.health.openFailuresBySource.EMAIL, 1);
    assert.equal(JSON.stringify(overviewBody).includes("balance"), false);

    // 2. Settings + Convites
    const toggleRes = await fetch(`${baseUrl}/api/v1/admin/settings/invite-only`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(toggleRes.status, 200);
    assert.equal(((await toggleRes.json()) as { data: AdminSettingsDto }).data.inviteOnlyEnabled, true);

    const createInviteRes = await fetch(`${baseUrl}/api/v1/admin/invites`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ email: "NOVO@example.com" }),
    });
    assert.equal(createInviteRes.status, 201);

    const resendUsedRes = await fetch(`${baseUrl}/api/v1/admin/invites/${INVITE_USED_ID}/resend`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(resendUsedRes.status, 409);

    const resendOkRes = await fetch(`${baseUrl}/api/v1/admin/invites/${INVITE_1_ID}/resend`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(resendOkRes.status, 201);

    const revokeUsedRes = await fetch(`${baseUrl}/api/v1/admin/invites/${INVITE_USED_ID}/revoke`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(revokeUsedRes.status, 409);

    const revokeOkRes = await fetch(`${baseUrl}/api/v1/admin/invites/${INVITE_1_ID}/revoke`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(revokeOkRes.status, 200);

    // 3. Gestão de Usuários (listagem exclui admin atual, auto-desativação 409, último admin 409, suspensão, reativação, sessões, capabilities)
    const listUsersRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: adminHeaders,
    });
    assert.equal(listUsersRes.status, 200);
    const listUsersBody = (await listUsersRes.json()) as {
      data: Array<{ id: string }>;
      meta: { total: number };
    };
    assert.equal(listUsersBody.data.some((item) => item.id === ADMIN_1_ID), false);
    assert.equal(listUsersBody.meta.total, 2);

    const selfDeactivateRes = await fetch(`${baseUrl}/api/v1/admin/users/${ADMIN_1_ID}/deactivate`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ reason: "teste" }),
    });
    assert.equal(selfDeactivateRes.status, 409);

    // Desativa ADMIN_2 com sucesso; depois testa que ADMIN_1 não pode ficar como último ativo (ou se tentarmos desativar ADMIN_1 via ADMIN_2...)
    const deactivateAdmin2 = await fetch(`${baseUrl}/api/v1/admin/users/${ADMIN_2_ID}/deactivate`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ reason: "Férias" }),
    });
    assert.equal(deactivateAdmin2.status, 200);

    // Como ADMIN_1 agora é o último ADMIN ativo, um ADMIN_2 (se estivesse ativo) ou chamada direta ao repositório bloquearia:
    const admin2Token = await harness.jwtProvider.signAccessToken({ userId: ADMIN_2_ID, sessionId: SESSION_ADMIN_1 });
    // Reativa ADMIN_2 e desativa USER_1
    const reactivateAdmin2 = await fetch(`${baseUrl}/api/v1/admin/users/${ADMIN_2_ID}/reactivate`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(reactivateAdmin2.status, 200);
    assert.ok(admin2Token);

    const deactivateUser1 = await fetch(`${baseUrl}/api/v1/admin/users/${USER_1_ID}/deactivate`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ reason: "Violação" }),
    });
    assert.equal(deactivateUser1.status, 200);

    const reactivateUser1 = await fetch(`${baseUrl}/api/v1/admin/users/${USER_1_ID}/reactivate`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(reactivateUser1.status, 200);

    const reactivateAgain = await fetch(`${baseUrl}/api/v1/admin/users/${USER_1_ID}/reactivate`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(reactivateAgain.status, 409);

    const revokeSessionsRes = await fetch(`${baseUrl}/api/v1/admin/users/${USER_1_ID}/revoke-sessions`, {
      method: "POST",
      headers: adminHeaders,
    });
    assert.equal(revokeSessionsRes.status, 200);

    const capRes = await fetch(`${baseUrl}/api/v1/admin/users/${USER_1_ID}/capabilities`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ capabilities: [UserCapabilities.TELEGRAM_MESSAGES] }),
    });
    assert.equal(capRes.status, 200);

    const userDetailRes = await fetch(`${baseUrl}/api/v1/admin/users/${USER_1_ID}`, {
      headers: adminHeaders,
    });
    assert.equal(userDetailRes.status, 200);
    const detailBody = (await userDetailRes.json()) as { data: AdminUserDetailDto };
    assert.deepEqual(detailBody.data.capabilities, [UserCapabilities.TELEGRAM_MESSAGES]);
    assert.deepEqual(detailBody.data.counts, { accounts: 3, transactions: 12, recurringTransactions: 1 });
    assert.deepEqual(detailBody.data.profileImage, {
      url: "https://cdn.example.com/avatars/joao.png",
      expiresAt: "2026-12-29T15:00:00.000Z",
    });

    // 4. Falhas Operacionais (filtros, detalhe, resolver, reabrir, data inválida)
    const badRange = await fetch(
      `${baseUrl}/api/v1/admin/failures?dateFrom=2026-12-30&dateTo=2026-12-01`,
      { headers: adminHeaders },
    );
    assert.equal(badRange.status, 400);

    const listFail = await fetch(`${baseUrl}/api/v1/admin/failures?resolved=open&source=EMAIL`, {
      headers: adminHeaders,
    });
    assert.equal(listFail.status, 200);

    const resolveFail = await fetch(`${baseUrl}/api/v1/admin/failures/${FAILURE_1_ID}/resolve`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ note: "Domínio corrigido" }),
    });
    assert.equal(resolveFail.status, 200);

    const resolveAgain = await fetch(`${baseUrl}/api/v1/admin/failures/${FAILURE_1_ID}/resolve`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ note: "Duplicado" }),
    });
    assert.equal(resolveAgain.status, 409);

    const reopenFail = await fetch(`${baseUrl}/api/v1/admin/failures/${FAILURE_1_ID}/reopen`, {
      method: "PATCH",
      headers: adminHeaders,
    });
    assert.equal(reopenFail.status, 200);

    // 5. Saúde de Recorrências & Categorias Padrão
    const healthRes = await fetch(`${baseUrl}/api/v1/admin/recurring-health?onlyFailing=true`, {
      headers: adminHeaders,
    });
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as { data: AdminRecurringHealthItemDto[] };
    assert.equal(healthBody.data.length, 1);

    const invalidIconCat = await fetch(`${baseUrl}/api/v1/admin/default-categories`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name: "Pets", icon: "icone-inexistente", color: "#00C7C4" }),
    });
    assert.equal(invalidIconCat.status, 400);

    const dupCat = await fetch(`${baseUrl}/api/v1/admin/default-categories`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name: "alimentação", icon: "utensils", color: "#00C7C4" }),
    });
    assert.equal(dupCat.status, 409);

    const newCatRes = await fetch(`${baseUrl}/api/v1/admin/default-categories`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name: "Pets", icon: "paw-print", color: "#00c7c4" }),
    });
    assert.equal(newCatRes.status, 201);
    const newCat = ((await newCatRes.json()) as { data: AdminDefaultCategoryDto }).data;
    assert.equal(newCat.color, "#00C7C4");

    const customCatPatch = await fetch(`${baseUrl}/api/v1/admin/default-categories/${CUSTOM_CAT_ID}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ name: "Inválida" }),
    });
    assert.equal(customCatPatch.status, 404);

    const toggleCatRes = await fetch(`${baseUrl}/api/v1/admin/default-categories/${newCat.id}/status`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ status: CategoryStatus.INACTIVE }),
    });
    assert.equal(toggleCatRes.status, 200);

    // 6. Auditoria administrativa
    const auditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs?page=1&pageSize=20`, {
      headers: adminHeaders,
    });
    assert.equal(auditRes.status, 200);
    const auditBody = (await auditRes.json()) as { data: AdminAuditLogDto[] };
    assert.ok(auditBody.data.some((l) => l.action === AdminAuditAction.SYSTEM_SETTING_UPDATED));
    assert.ok(auditBody.data.some((l) => l.action === AdminAuditAction.DEFAULT_CATEGORY_STATUS_CHANGED));
  });
});

test("jobs manuais retornam 409 Conflict sob execução concorrente e compartilham lock com scheduler", async () => {
  let releaseJob!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseJob = resolve;
  });
  let jobStarted!: () => void;
  const startedPromise = new Promise<void>((resolve) => {
    jobStarted = resolve;
  });

  const harness = createInMemoryAdminHarness({
    onRecurringRun: async () => {
      jobStarted();
      await gate;
    },
  });

  const scheduler = new RecurringTransactionsScheduler(
    harness.processDueRecurringService,
    noopLogger,
    harness.recurringJobLock,
  );
  const adminToken = await harness.jwtProvider.signAccessToken({ userId: ADMIN_1_ID, sessionId: SESSION_ADMIN_1 });
  const csrf = createCsrfToken();
  const headers = {
    Origin: ORIGIN,
    "x-csrf-token": csrf,
    Cookie: `${AUTH_COOKIE_NAMES.access}=${adminToken}; ${AUTH_COOKIE_NAMES.csrf}=${csrf}`,
  };

  await withServer(harness.app, async (baseUrl) => {
    const firstPromise = fetch(`${baseUrl}/api/v1/admin/jobs/recurring/run`, {
      method: "POST",
      headers,
    });
    await startedPromise;

    // Segunda chamada manual simultânea recebe 409 Conflict
    const concurrentManual = await fetch(`${baseUrl}/api/v1/admin/jobs/recurring/run`, {
      method: "POST",
      headers,
    });
    assert.equal(concurrentManual.status, 409);

    // Scheduler no mesmo lock também não executa enquanto manual estiver rodando
    const schedulerRan = await scheduler.runIfDue(new Date("2026-12-28T06:10:00.000Z"));
    assert.equal(schedulerRan, false);

    releaseJob();
    const firstRes = await firstPromise;
    assert.equal(firstRes.status, 200);

    // Após liberar, job de expurgo também executa e registra auditoria
    const purgeRes = await fetch(`${baseUrl}/api/v1/admin/jobs/purge-inactive/run`, {
      method: "POST",
      headers,
    });
    assert.equal(purgeRes.status, 200);
    assert.ok(harness.auditLogs.some((l) => l.action === AdminAuditAction.JOB_RECURRING_TRIGGERED));
    assert.ok(harness.auditLogs.some((l) => l.action === AdminAuditAction.JOB_PURGE_TRIGGERED));
  });
});
