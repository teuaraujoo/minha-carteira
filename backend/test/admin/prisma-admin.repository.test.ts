import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AdminAuditAction } from "../../src/modules/admin/domain/enums/admin.enums.js";
import { PrismaAdminRepository } from "../../src/modules/admin/infrastructure/repositories/prisma-admin.repository.js";
import { UserDeactivationSource, UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { OperationalFailureSource } from "../../src/shared/application/observability/operational-failure-recorder.js";

const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const TARGET_ID = "22222222-2222-4222-8222-222222222222";

test("PrismaAdminRepository.deactivateUserByAdmin bloqueia último ADMIN ativo e revoga sessões com ADMINISTRATIVE_ACTION", async () => {
  let activeAdminCount = 0;
  const captured: {
    userUpdate?: Record<string, unknown>;
    refreshUpdate?: Record<string, unknown>;
  } = {};
  const now = new Date("2026-12-28T12:00:00.000Z");

  let targetRole = UserRoles.ADMIN;
  const prisma = {
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        $queryRaw: async () => [],
        user: {
          findUnique: async (args: { include?: unknown }) => {
            if (args.include) {
              return {
                id: TARGET_ID,
                username: "target",
                name: "Target",
                email: "target@example.com",
                phone: "+5585999999999",
                role: targetRole,
                status: UserStatus.INACTIVE,
                capabilities: [],
                deactivatedByType: UserDeactivationSource.ADMIN,
                deactivationReason: "Motivo",
                inactivatedAt: now,
                createdAt: now,
                updatedAt: now,
                deactivatedBy: { id: ACTOR_ID, username: "admin", name: "Admin", email: "admin@example.com" },
                onboarding: null,
                _count: { accounts: 1, transactions: 2, recurringTransactions: 0 },
              };
            }
            return { id: TARGET_ID, role: targetRole, status: UserStatus.ACTIVE };
          },
          count: async () => activeAdminCount,
          updateMany: async (args: { data: Record<string, unknown> }) => {
            captured.userUpdate = args.data;
            return { count: 1 };
          },
        },
        refreshToken: {
          updateMany: async (args: { data: Record<string, unknown> }) => {
            captured.refreshUpdate = args.data;
            return { count: 2 };
          },
        },
      }),
  } as unknown as PrismaClient;

  const repo = new PrismaAdminRepository(prisma);

  const lastAdmin = await repo.deactivateUserByAdmin({
    targetUserId: TARGET_ID,
    actorUserId: ACTOR_ID,
    reason: "Teste",
    now,
  });
  assert.equal(lastAdmin.status, "LAST_ADMIN");
  assert.equal(captured.userUpdate, undefined);

  targetRole = UserRoles.USER;
  activeAdminCount = 1;
  const deactivated = await repo.deactivateUserByAdmin({
    targetUserId: TARGET_ID,
    actorUserId: ACTOR_ID,
    reason: "Motivo",
    now,
  });
  assert.equal(deactivated.status, "DEACTIVATED");
  assert.equal(deactivated.revokedSessionsCount, 2);
  const updatedData = captured.userUpdate as Record<string, unknown> | undefined;
  const refreshData = captured.refreshUpdate as Record<string, unknown> | undefined;
  assert.equal(updatedData?.deactivatedByType, "ADMIN");
  assert.equal(updatedData?.deactivatedByUserId, ACTOR_ID);
  assert.equal(updatedData?.deactivationReason, "Motivo");
  assert.equal(refreshData?.revokeReason, "ADMINISTRATIVE_ACTION");
});

test("PrismaAdminRepository.getOverview e listAuditLogs agregam dados sem expor valores financeiros", async () => {
  const now = new Date("2026-12-28T12:00:00.000Z");
  const prisma = {
    user: { count: async () => 10 },
    userOnboarding: { count: async () => 4 },
    systemSetting: { findUnique: async () => ({ key: "invite_only_enabled", value: "true", updatedAt: now }) },
    accessInvite: { count: async () => 2 },
    operationalFailure: {
      count: async () => 3,
      groupBy: async () => [
        { source: OperationalFailureSource.EMAIL, _count: { _all: 2 } },
        { source: OperationalFailureSource.ACCOUNT_PURGE, _count: { _all: 1 } },
      ],
    },
    recurringTransaction: { count: async () => 1 },
    category: { count: async () => 16 },
    adminAuditLog: {
      findMany: async () => [
        {
          id: "log-1",
          actorUserId: ACTOR_ID,
          action: AdminAuditAction.INVITE_CREATED,
          targetType: "access_invite",
          targetId: "inv-1",
          reason: null,
          metadata: { email: "a@example.com" },
          ipAddress: "127.0.0.1",
          createdAt: now,
          actorUser: { id: ACTOR_ID, username: "admin", name: "Admin", email: "admin@example.com" },
        },
      ],
      count: async () => 1,
    },
  } as unknown as PrismaClient;

  const repo = new PrismaAdminRepository(prisma);
  const overview = await repo.getOverview(now);
  assert.equal(overview.access.inviteOnlyEnabled, true);
  assert.deepEqual(overview.health.openFailuresBySource, {
    EMAIL: 2,
    NOTIFICATION: 0,
    RECURRING_PROCESSING: 0,
    ACCOUNT_PURGE: 1,
  });

  const logs = await repo.listAuditLogs({ page: 1, pageSize: 20, offset: 0 });
  assert.equal(logs.total, 1);
  assert.equal(logs.items[0]?.action, AdminAuditAction.INVITE_CREATED);
});
