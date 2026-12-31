import assert from "node:assert/strict";
import test from "node:test";
import { NotificationsService } from "../../src/modules/notifications/application/services/notifications.service.js";
import {
  Notification,
  NotificationPreference,
} from "../../src/modules/notifications/domain/entities/notification.entity.js";
import {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../../src/modules/notifications/domain/enums/notification.enums.js";
import type {
  CreateNotificationRecordInput,
  INotificationRepository,
  NotificationBudgetUsageSnapshot,
  NotificationGoalDeadlineCandidate,
  NotificationGroupDeadlineCandidate,
  NotificationPendingTransactionCandidate,
  UpdateNotificationPreferencePatch,
} from "../../src/modules/notifications/domain/interfaces/notification-repository.interface.js";
import type { AppLogger } from "../../src/shared/application/logging/app-logger.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";

class InMemoryNotificationRepository implements INotificationRepository {
  notifications: Notification[] = [];
  preferences = new Map<string, NotificationPreference>();
  goals: NotificationGoalDeadlineCandidate[] = [];
  groups: NotificationGroupDeadlineCandidate[] = [];
  pendingTxs: NotificationPendingTransactionCandidate[] = [];
  budgetSnapshot: NotificationBudgetUsageSnapshot | null = null;
  queryCalls = { goals: 0, groups: 0, pending: 0 };
  throwOnCreate = false;

  async create(input: CreateNotificationRecordInput): Promise<Notification | null> {
    if (this.throwOnCreate) {
      throw new Error("Erro simulado de banco");
    }
    if (
      input.dedupeKey &&
      this.notifications.some(
        (item) => item.userId === input.userId && item.dedupeKey === input.dedupeKey,
      )
    ) {
      return null;
    }
    const created = new Notification({
      ...input,
      actionResolved: input.actionResolved ?? false,
      readAt: null,
      createdAt: new Date(),
    });
    this.notifications.push(created);
    return created;
  }

  async createManyIgnoreDuplicates(inputs: CreateNotificationRecordInput[]): Promise<number> {
    let inserted = 0;
    for (const input of inputs) {
      const created = await this.create(input);
      if (created) inserted += 1;
    }
    return inserted;
  }

  async listByUser(params: {
    userId: string;
    unreadOnly?: boolean;
    offset: number;
    limit: number;
  }): Promise<{ items: Notification[]; total: number; unreadCount: number }> {
    const owned = this.notifications.filter((n) => n.userId === params.userId);
    const unreadCount = owned.filter((n) => n.readAt === null).length;
    const filtered = params.unreadOnly ? owned.filter((n) => n.readAt === null) : owned;
    const sorted = [...filtered].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      items: sorted.slice(params.offset, params.offset + params.limit),
      total: sorted.length,
      unreadCount,
    };
  }

  async markAsRead(id: string, userId: string, readAt: Date): Promise<Notification | null> {
    const idx = this.notifications.findIndex((n) => n.id === id && n.userId === userId);
    if (idx === -1) return null;
    const current = this.notifications[idx]!;
    if (current.readAt !== null) return current;
    const updated = new Notification({ ...current, readAt });
    this.notifications[idx] = updated;
    return updated;
  }

  async markAllAsRead(userId: string, readAt: Date): Promise<number> {
    let count = 0;
    this.notifications = this.notifications.map((item) => {
      if (item.userId === userId && item.readAt === null) {
        count += 1;
        return new Notification({ ...item, readAt });
      }
      return item;
    });
    return count;
  }

  async deleteByIdAndUser(id: string, userId: string): Promise<boolean> {
    const before = this.notifications.length;
    this.notifications = this.notifications.filter(
      (item) => !(item.id === id && item.userId === userId),
    );
    return this.notifications.length < before;
  }

  async resolveActionNotifications(params: {
    userId: string;
    actionType: NotificationActionType;
    actionEntityId: string;
    resolvedAt: Date;
  }): Promise<number> {
    let count = 0;
    this.notifications = this.notifications.map((item) => {
      if (
        item.userId === params.userId &&
        item.actionType === params.actionType &&
        item.actionEntityId === params.actionEntityId &&
        !item.actionResolved
      ) {
        count += 1;
        return new Notification({
          ...item,
          actionResolved: true,
          readAt: item.readAt ?? params.resolvedAt,
        });
      }
      return item;
    });
    return count;
  }

  async getPreferences(userId: string): Promise<NotificationPreference> {
    return this.preferences.get(userId) ?? NotificationPreference.createDefault(userId);
  }

  async upsertPreferences(
    userId: string,
    patch: UpdateNotificationPreferencePatch,
  ): Promise<NotificationPreference> {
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

  async findGoalsWithUpcomingDeadline(): Promise<NotificationGoalDeadlineCandidate[]> {
    this.queryCalls.goals += 1;
    return this.goals;
  }

  async findGroupsWithUpcomingDeadline(): Promise<NotificationGroupDeadlineCandidate[]> {
    this.queryCalls.groups += 1;
    return this.groups;
  }

  async findPendingTransactionsDueUpTo(): Promise<NotificationPendingTransactionCandidate[]> {
    this.queryCalls.pending += 1;
    return this.pendingTxs;
  }

  async findBudgetUsageForCategoryAndCompetence(): Promise<NotificationBudgetUsageSnapshot | null> {
    return this.budgetSnapshot;
  }
}

test("emit respeita preferências da categoria, deduplica por dedupeKey e sanitiza actionUrl", async () => {
  const repo = new InMemoryNotificationRepository();
  const warnings: unknown[] = [];
  const spyLogger: AppLogger = {
    ...noopLogger,
    warn: (entry) => {
      warnings.push(entry);
    },
  };
  const service = new NotificationsService(repo, spyLogger);

  await service.emit({
    userId: "u1",
    category: NotificationCategory.SOCIAL,
    type: NotificationType.FRIEND_REQUEST_RECEIVED,
    title: "Convite",
    message: "João convidou você",
    actionUrl: "https://evil.example/phish",
    dedupeKey: "req:1",
  });
  await service.emit({
    userId: "u1",
    category: NotificationCategory.SOCIAL,
    type: NotificationType.FRIEND_REQUEST_RECEIVED,
    title: "Convite duplicado",
    message: "Não deve duplicar",
    actionUrl: "/friends",
    dedupeKey: "req:1",
  });

  assert.equal(repo.notifications.length, 1);
  assert.equal(repo.notifications[0]!.actionUrl, null);

  await service.updatePreferences("u1", { socialEnabled: false });
  await service.emit({
    userId: "u1",
    category: NotificationCategory.SOCIAL,
    type: NotificationType.FRIEND_REQUEST_ACCEPTED,
    title: "Aceito",
    message: "Não deve emitir com social desativado",
    actionUrl: "/friends",
  });
  assert.equal(repo.notifications.length, 1);

  repo.throwOnCreate = true;
  await service.emit({
    userId: "u1",
    category: NotificationCategory.SECURITY,
    type: NotificationType.PASSWORD_CHANGED,
    title: "Senha",
    message: "Alterada",
    actionUrl: "/settings",
  });
  assert.equal(warnings.length, 1);
});

test("evaluateTimeBasedNotifications gera prazos, aplica cooldown de 5min e respeita preferências", async () => {
  const repo = new InMemoryNotificationRepository();
  const now = new Date("2026-12-24T12:00:00.000Z");
  repo.goals = [
    {
      id: "goal-1",
      name: "Reserva",
      targetDate: new Date("2026-12-29T00:00:00.000Z"),
      status: "ACTIVE",
    },
  ];
  repo.groups = [
    {
      id: "group-1",
      name: "Viagem",
      targetDate: new Date("2026-12-24T00:00:00.000Z"),
    },
  ];
  repo.pendingTxs = [
    {
      id: "tx-1",
      description: "Aluguel",
      amount: 1500,
      transactionDate: new Date("2026-12-23T00:00:00.000Z"),
    },
  ];

  const service = new NotificationsService(repo, noopLogger);
  await service.evaluateTimeBasedNotifications("u1", now);

  assert.equal(repo.notifications.length, 3);
  assert.equal(repo.queryCalls.goals, 1);
  assert.equal(repo.queryCalls.groups, 1);
  assert.equal(repo.queryCalls.pending, 1);
  assert.ok(repo.notifications.some((n) => n.dedupeKey === "goal:deadline:7d:goal-1:2026-12-29"));
  assert.ok(repo.notifications.some((n) => n.dedupeKey === "group:deadline:today:group-1:2026-12-24"));
  assert.ok(repo.notifications.some((n) => n.dedupeKey === "tx:pending:overdue:tx-1:2026-12-24"));

  // Dentro do cooldown de 5min não consulta novamente
  await service.evaluateTimeBasedNotifications("u1", new Date(now.getTime() + 60_000));
  assert.equal(repo.queryCalls.goals, 1);

  // Após 5min reavalia sem duplicar as mesmas chaves
  await service.evaluateTimeBasedNotifications("u1", new Date(now.getTime() + 6 * 60_000));
  assert.equal(repo.queryCalls.goals, 2);
  assert.equal(repo.notifications.length, 3);

  // Desabilitando FINANCE, só consulta GOALS_GROUPS após invalidar cooldown via updatePreferences
  await service.updatePreferences("u1", { financeEnabled: false });
  await service.evaluateTimeBasedNotifications("u1", new Date(now.getTime() + 7 * 60_000));
  assert.equal(repo.queryCalls.goals, 3);
  assert.equal(repo.queryCalls.pending, 2);
});

test("checkBudgetThresholdsForExpense emite 80% e 100% com deduplicação por orçamento", async () => {
  const repo = new InMemoryNotificationRepository();
  const service = new NotificationsService(repo, noopLogger);

  repo.budgetSnapshot = {
    budgetId: "b1",
    categoryId: "c1",
    categoryName: "Alimentação",
    year: 2026,
    month: 12,
    limitAmount: 1000,
    spentAmount: 790,
    usagePercentage: 79,
  };
  await service.checkBudgetThresholdsForExpense({
    userId: "u1",
    categoryId: "c1",
    transactionDate: new Date("2026-12-24T12:00:00.000Z"),
  });
  assert.equal(repo.notifications.length, 0);

  repo.budgetSnapshot.spentAmount = 850;
  repo.budgetSnapshot.usagePercentage = 85;
  await service.checkBudgetThresholdsForExpense({
    userId: "u1",
    categoryId: "c1",
    transactionDate: new Date("2026-12-24T12:00:00.000Z"),
  });
  assert.equal(repo.notifications.length, 1);
  assert.equal(repo.notifications[0]!.type, NotificationType.BUDGET_WARNING_80);
  assert.equal(repo.notifications[0]!.dedupeKey, "budget:80:b1");

  repo.budgetSnapshot.spentAmount = 1100;
  repo.budgetSnapshot.usagePercentage = 110;
  await service.checkBudgetThresholdsForExpense({
    userId: "u1",
    categoryId: "c1",
    transactionDate: new Date("2026-12-24T12:00:00.000Z"),
  });
  assert.equal(repo.notifications.length, 2);
  assert.equal(repo.notifications[1]!.type, NotificationType.BUDGET_EXCEEDED_100);
  assert.equal(repo.notifications[1]!.dedupeKey, "budget:100:b1");
});

test("resolveAction marca convites acionáveis como resolvidos e lidos", async () => {
  const repo = new InMemoryNotificationRepository();
  const service = new NotificationsService(repo, noopLogger);

  await service.emit({
    userId: "u1",
    category: NotificationCategory.SOCIAL,
    type: NotificationType.FRIEND_REQUEST_RECEIVED,
    title: "Convite",
    message: "Aceite o convite",
    actionUrl: "/friends",
    actionType: NotificationActionType.FRIEND_REQUEST,
    actionEntityId: "fr-1",
  });

  await service.resolveAction({
    userId: "u1",
    actionType: NotificationActionType.FRIEND_REQUEST,
    actionEntityId: "fr-1",
  });

  assert.equal(repo.notifications[0]!.actionResolved, true);
  assert.ok(repo.notifications[0]!.readAt !== null);
});

test("notifyRecurringTransactionGenerated gera título e texto específicos para TRANSFER", async () => {
  const repo = new InMemoryNotificationRepository();
  const service = new NotificationsService(repo, noopLogger);

  await service.notifyRecurringTransactionGenerated({
    userId: "u1",
    recurringTransactionId: "rec-1",
    recurringName: "Aporte mensal",
    occurrenceDate: "2026-12-20",
    count: 1,
    totalAmount: 500,
    type: "TRANSFER",
  });

  assert.equal(repo.notifications.length, 1);
  assert.equal(repo.notifications[0]!.title, "Transferência recorrente gerada");
  assert.match(repo.notifications[0]!.message, /transferência/i);
});
