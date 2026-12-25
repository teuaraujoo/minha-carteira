import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router } from "express";
import type { Express } from "express";
import { createApp } from "../../src/app/app.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import { NotificationsService } from "../../src/modules/notifications/application/services/notifications.service.js";
import {
  Notification,
  NotificationPreference,
} from "../../src/modules/notifications/domain/entities/notification.entity.js";
import {
  NotificationCategory,
  NotificationType,
} from "../../src/modules/notifications/domain/enums/notification.enums.js";
import type {
  CreateNotificationRecordInput,
  INotificationRepository,
  UpdateNotificationPreferencePatch,
} from "../../src/modules/notifications/domain/interfaces/notification-repository.interface.js";
import { createNotificationsRouter } from "../../src/modules/notifications/presentation/routes/notifications.routes.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

const ORIGIN = "https://carteira.example";
const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";
const SESSION_1 = "33333333-3333-4333-8333-333333333333";
const SESSION_2 = "44444444-4444-4444-8444-444444444444";
const NOTIF_1 = "55555555-5555-4555-8555-555555555555";
const NOTIF_2 = "66666666-6666-4666-8666-666666666666";

class HttpMemoryNotificationRepo implements INotificationRepository {
  items: Notification[] = [
    new Notification({
      id: NOTIF_1,
      userId: USER_1,
      category: NotificationCategory.SECURITY,
      type: NotificationType.PASSWORD_CHANGED,
      title: "Senha alterada",
      message: "Sua senha foi atualizada.",
      actionUrl: "/settings",
      actionType: null,
      actionEntityId: null,
      actionResolved: false,
      metadata: null,
      dedupeKey: null,
      readAt: null,
      createdAt: new Date("2026-12-24T12:00:00.000Z"),
    }),
    new Notification({
      id: NOTIF_2,
      userId: USER_2,
      category: NotificationCategory.FINANCE,
      type: NotificationType.BUDGET_EXCEEDED_100,
      title: "Outro usuário",
      message: "Pertence ao usuário 2",
      actionUrl: "/budgets",
      actionType: null,
      actionEntityId: null,
      actionResolved: false,
      metadata: null,
      dedupeKey: null,
      readAt: null,
      createdAt: new Date("2026-12-24T11:00:00.000Z"),
    }),
  ];
  preferences = new Map<string, NotificationPreference>();

  async create(input: CreateNotificationRecordInput) {
    const created = new Notification({
      ...input,
      actionResolved: input.actionResolved ?? false,
      readAt: null,
      createdAt: new Date(),
    });
    this.items.push(created);
    return created;
  }

  async createManyIgnoreDuplicates(inputs: CreateNotificationRecordInput[]) {
    for (const input of inputs) await this.create(input);
    return inputs.length;
  }

  async listByUser(params: {
    userId: string;
    unreadOnly?: boolean;
    offset: number;
    limit: number;
  }) {
    const owned = this.items.filter((n) => n.userId === params.userId);
    const unreadCount = owned.filter((n) => n.readAt === null).length;
    const filtered = params.unreadOnly ? owned.filter((n) => n.readAt === null) : owned;
    return {
      items: filtered.slice(params.offset, params.offset + params.limit),
      total: filtered.length,
      unreadCount,
    };
  }

  async markAsRead(id: string, userId: string, readAt: Date) {
    const idx = this.items.findIndex((n) => n.id === id && n.userId === userId);
    if (idx === -1) return null;
    const updated = new Notification({ ...this.items[idx]!, readAt: this.items[idx]!.readAt ?? readAt });
    this.items[idx] = updated;
    return updated;
  }

  async markAllAsRead(userId: string, readAt: Date) {
    let count = 0;
    this.items = this.items.map((n) => {
      if (n.userId === userId && n.readAt === null) {
        count += 1;
        return new Notification({ ...n, readAt });
      }
      return n;
    });
    return count;
  }

  async deleteByIdAndUser(id: string, userId: string) {
    const before = this.items.length;
    this.items = this.items.filter((n) => !(n.id === id && n.userId === userId));
    return this.items.length < before;
  }

  async resolveActionNotifications() {
    return 0;
  }

  async getPreferences(userId: string) {
    return this.preferences.get(userId) ?? NotificationPreference.createDefault(userId);
  }

  async upsertPreferences(userId: string, patch: UpdateNotificationPreferencePatch) {
    const current = await this.getPreferences(userId);
    const updated = new NotificationPreference({
      userId,
      socialEnabled: patch.socialEnabled ?? current.socialEnabled,
      goalsGroupsEnabled: patch.goalsGroupsEnabled ?? current.goalsGroupsEnabled,
      financeEnabled: patch.financeEnabled ?? current.financeEnabled,
      securityEnabled: patch.securityEnabled ?? current.securityEnabled,
      soundEnabled: patch.soundEnabled ?? current.soundEnabled,
      updatedAt: new Date(),
    });
    this.preferences.set(userId, updated);
    return updated;
  }

  async findGoalsWithUpcomingDeadline() {
    return [];
  }
  async findGroupsWithUpcomingDeadline() {
    return [];
  }
  async findPendingTransactionsDueUpTo() {
    return [];
  }
  async findBudgetUsageForCategoryAndCompetence() {
    return null;
  }
}

async function withNotificationsServer(
  run: (ctx: { baseUrl: string; cookie1: string; cookie2: string; csrfToken: string }) => Promise<void>,
): Promise<void> {
  const repo = new HttpMemoryNotificationRepo();
  const service = new NotificationsService(repo, noopLogger);
  const jwtProvider = new JsonWebTokenProvider("segredo-notifications-http-test", "minha-carteira-api");
  const token1 = await jwtProvider.signAccessToken({ userId: USER_1, sessionId: SESSION_1 });
  const token2 = await jwtProvider.signAccessToken({ userId: USER_2, sessionId: SESSION_2 });
  const csrfToken = createCsrfToken();

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (id) => {
      if (id === SESSION_1) return { id: SESSION_1, userId: USER_1 } as never;
      if (id === SESSION_2) return { id: SESSION_2, userId: USER_2 } as never;
      return null;
    },
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };

  const userService = {
    findActiveUserById: async (userId: string) => ({
      id: userId,
      role: "USER",
      capabilities: [],
      status: UserStatus.ACTIVE,
    }),
  } as unknown as UserService;

  const notificationsRouter = createNotificationsRouter(
    service,
    jwtProvider,
    refreshTokenRepository,
    userService,
    [ORIGIN],
  );

  const app: Express = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    notificationsRouter,
    allowedOrigins: [ORIGIN],
  });

  const server: Server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  try {
    const { port } = server.address() as AddressInfo;
    await run({
      baseUrl: `http://127.0.0.1:${port}`,
      cookie1: `${AUTH_COOKIE_NAMES.access}=${token1}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      cookie2: `${AUTH_COOKIE_NAMES.access}=${token2}; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      csrfToken,
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("endpoints /api/v1/notifications exigem auth, CSRF, validam Zod .strict() e isolam anti-IDOR", async () => {
  await withNotificationsServer(async ({ baseUrl, cookie1, cookie2, csrfToken }) => {
    // 1. Sem autenticação -> 401
    assert.equal((await fetch(`${baseUrl}/api/v1/notifications`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/v1/notifications/preferences`)).status, 401);

    // 2. Sem CSRF -> 403
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/notifications/read-all`, {
          method: "POST",
          headers: { Cookie: cookie1, Origin: ORIGIN },
        })
      ).status,
      403,
    );

    // 3. Listagem e preferências padrão
    const listRes = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Cookie: cookie1 },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string }>; unreadCount: number };
      meta: { total: number };
    };
    assert.equal(listBody.data.items.length, 1);
    assert.equal(listBody.data.unreadCount, 1);

    const prefsRes = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      headers: { Cookie: cookie1 },
    });
    assert.equal(prefsRes.status, 200);
    const prefsBody = (await prefsRes.json()) as {
      data: { socialEnabled: boolean; securityEnabled: boolean };
    };
    assert.equal(prefsBody.data.socialEnabled, true);

    // 4. Validação Zod .strict() e PATCH preferências
    const badPrefs = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie1,
        Origin: ORIGIN,
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({}),
    });
    assert.equal(badPrefs.status, 400);

    const okPrefs = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie1,
        Origin: ORIGIN,
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify({ socialEnabled: false, soundEnabled: false }),
    });
    assert.equal(okPrefs.status, 200);
    const updatedPrefsBody = (await okPrefs.json()) as { data: { socialEnabled: boolean; soundEnabled: boolean } };
    assert.equal(updatedPrefsBody.data.socialEnabled, false);
    assert.equal(updatedPrefsBody.data.soundEnabled, false);

    // 5. Anti-IDOR 404 ao ler ou excluir notificação de outro usuário
    const idorRead = await fetch(`${baseUrl}/api/v1/notifications/${NOTIF_1}/read`, {
      method: "PATCH",
      headers: { Cookie: cookie2, Origin: ORIGIN, "x-csrf-token": csrfToken },
    });
    assert.equal(idorRead.status, 404);

    const idorDelete = await fetch(`${baseUrl}/api/v1/notifications/${NOTIF_1}`, {
      method: "DELETE",
      headers: { Cookie: cookie2, Origin: ORIGIN, "x-csrf-token": csrfToken },
    });
    assert.equal(idorDelete.status, 404);

    // 6. Marcar lida, marcar todas, excluir 204
    const markReadRes = await fetch(`${baseUrl}/api/v1/notifications/${NOTIF_1}/read`, {
      method: "PATCH",
      headers: { Cookie: cookie1, Origin: ORIGIN, "x-csrf-token": csrfToken },
    });
    assert.equal(markReadRes.status, 200);

    const readAllRes = await fetch(`${baseUrl}/api/v1/notifications/read-all`, {
      method: "POST",
      headers: { Cookie: cookie1, Origin: ORIGIN, "x-csrf-token": csrfToken },
    });
    assert.equal(readAllRes.status, 200);

    const deleteRes = await fetch(`${baseUrl}/api/v1/notifications/${NOTIF_1}`, {
      method: "DELETE",
      headers: { Cookie: cookie1, Origin: ORIGIN, "x-csrf-token": csrfToken },
    });
    assert.equal(deleteRes.status, 204);
  });
});
