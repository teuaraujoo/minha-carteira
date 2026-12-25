import type { Prisma, PrismaClient } from "../../../../../generated/prisma/client.js";
import { Notification, NotificationPreference } from "../../domain/entities/notification.entity.js";
import type {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../../domain/enums/notification.enums.js";
import type {
  CreateNotificationRecordInput,
  INotificationRepository,
  NotificationBudgetUsageSnapshot,
  NotificationGoalDeadlineCandidate,
  NotificationGroupDeadlineCandidate,
  NotificationPendingTransactionCandidate,
  UpdateNotificationPreferencePatch,
} from "../../domain/interfaces/notification-repository.interface.js";

function mapNotificationRow(row: {
  id: string;
  userId: string;
  category: string;
  type: string;
  title: string;
  message: string;
  actionUrl: string | null;
  actionType: string | null;
  actionEntityId: string | null;
  actionResolved: boolean;
  metadata: unknown;
  dedupeKey: string | null;
  readAt: Date | null;
  createdAt: Date;
}): Notification {
  const metadata =
    row.metadata !== null && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : null;

  return new Notification({
    id: row.id,
    userId: row.userId,
    category: row.category as NotificationCategory,
    type: row.type as NotificationType,
    title: row.title,
    message: row.message,
    actionUrl: row.actionUrl,
    actionType: (row.actionType as NotificationActionType | null) ?? null,
    actionEntityId: row.actionEntityId,
    actionResolved: row.actionResolved,
    metadata,
    dedupeKey: row.dedupeKey,
    readAt: row.readAt,
    createdAt: row.createdAt,
  });
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export class PrismaNotificationRepository implements INotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateNotificationRecordInput): Promise<Notification | null> {
    try {
      const row = await this.prisma.notification.create({
        data: {
          id: input.id,
          userId: input.userId,
          category: input.category,
          type: input.type,
          title: input.title,
          message: input.message,
          actionUrl: input.actionUrl,
          actionType: input.actionType,
          actionEntityId: input.actionEntityId,
          actionResolved: input.actionResolved ?? false,
          ...(input.metadata !== null ? { metadata: input.metadata as Prisma.InputJsonValue } : {}),
          dedupeKey: input.dedupeKey,
        },
      });
      return mapNotificationRow(row);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return null;
      }
      throw error;
    }
  }

  async createManyIgnoreDuplicates(inputs: CreateNotificationRecordInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    const result = await this.prisma.notification.createMany({
      data: inputs.map((input) => ({
        id: input.id,
        userId: input.userId,
        category: input.category,
        type: input.type,
        title: input.title,
        message: input.message,
        actionUrl: input.actionUrl,
        actionType: input.actionType,
        actionEntityId: input.actionEntityId,
        actionResolved: input.actionResolved ?? false,
        ...(input.metadata !== null ? { metadata: input.metadata as Prisma.InputJsonValue } : {}),
        dedupeKey: input.dedupeKey,
      })),
      skipDuplicates: true,
    });
    return result.count;
  }

  async listByUser(params: {
    userId: string;
    unreadOnly?: boolean;
    offset: number;
    limit: number;
  }): Promise<{ items: Notification[]; total: number; unreadCount: number }> {
    const where = {
      userId: params.userId,
      ...(params.unreadOnly ? { readAt: null } : {}),
    };

    const [rows, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        skip: params.offset,
        take: params.limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({
        where: { userId: params.userId, readAt: null },
      }),
    ]);

    return {
      items: rows.map(mapNotificationRow),
      total,
      unreadCount,
    };
  }

  async markAsRead(id: string, userId: string, readAt: Date): Promise<Notification | null> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return null;
    }
    if (existing.readAt !== null) {
      return mapNotificationRow(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id: existing.id },
      data: { readAt },
    });
    return mapNotificationRow(updated);
  }

  async markAllAsRead(userId: string, readAt: Date): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt },
    });
    return result.count;
  }

  async deleteByIdAndUser(id: string, userId: string): Promise<boolean> {
    const result = await this.prisma.notification.deleteMany({
      where: { id, userId },
    });
    return result.count > 0;
  }

  async resolveActionNotifications(params: {
    userId: string;
    actionType: NotificationActionType;
    actionEntityId: string;
    resolvedAt: Date;
  }): Promise<number> {
    const [unreadResolved, readResolved] = await Promise.all([
      this.prisma.notification.updateMany({
        where: {
          userId: params.userId,
          actionType: params.actionType,
          actionEntityId: params.actionEntityId,
          actionResolved: false,
          readAt: null,
        },
        data: {
          actionResolved: true,
          readAt: params.resolvedAt,
        },
      }),
      this.prisma.notification.updateMany({
        where: {
          userId: params.userId,
          actionType: params.actionType,
          actionEntityId: params.actionEntityId,
          actionResolved: false,
          readAt: { not: null },
        },
        data: {
          actionResolved: true,
        },
      }),
    ]);

    return unreadResolved.count + readResolved.count;
  }

  async getPreferences(userId: string): Promise<NotificationPreference> {
    const row = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    if (!row) {
      return NotificationPreference.createDefault(userId);
    }

    return new NotificationPreference({
      userId: row.userId,
      socialEnabled: row.socialEnabled,
      goalsGroupsEnabled: row.goalsGroupsEnabled,
      financeEnabled: row.financeEnabled,
      securityEnabled: row.securityEnabled,
      soundEnabled: row.soundEnabled,
      updatedAt: row.updatedAt,
    });
  }

  async upsertPreferences(
    userId: string,
    patch: UpdateNotificationPreferencePatch,
  ): Promise<NotificationPreference> {
    const row = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        socialEnabled: patch.socialEnabled ?? true,
        goalsGroupsEnabled: patch.goalsGroupsEnabled ?? true,
        financeEnabled: patch.financeEnabled ?? true,
        securityEnabled: patch.securityEnabled ?? true,
        soundEnabled: patch.soundEnabled ?? true,
      },
      update: {
        ...(patch.socialEnabled !== undefined ? { socialEnabled: patch.socialEnabled } : {}),
        ...(patch.goalsGroupsEnabled !== undefined
          ? { goalsGroupsEnabled: patch.goalsGroupsEnabled }
          : {}),
        ...(patch.financeEnabled !== undefined ? { financeEnabled: patch.financeEnabled } : {}),
        ...(patch.securityEnabled !== undefined ? { securityEnabled: patch.securityEnabled } : {}),
        ...(patch.soundEnabled !== undefined ? { soundEnabled: patch.soundEnabled } : {}),
      },
    });

    return new NotificationPreference({
      userId: row.userId,
      socialEnabled: row.socialEnabled,
      goalsGroupsEnabled: row.goalsGroupsEnabled,
      financeEnabled: row.financeEnabled,
      securityEnabled: row.securityEnabled,
      soundEnabled: row.soundEnabled,
      updatedAt: row.updatedAt,
    });
  }

  async findGoalsWithUpcomingDeadline(
    userId: string,
    maxTargetDate: Date,
  ): Promise<NotificationGoalDeadlineCandidate[]> {
    const rows = await this.prisma.goal.findMany({
      where: {
        userId,
        status: { in: ["ACTIVE", "PAUSED"] },
        targetDate: { not: null, lte: maxTargetDate },
      },
      select: {
        id: true,
        name: true,
        targetDate: true,
        status: true,
      },
    });

    return rows
      .filter((row): row is typeof row & { targetDate: Date } => row.targetDate !== null)
      .map((row) => ({
        id: row.id,
        name: row.name,
        targetDate: row.targetDate,
        status: row.status,
      }));
  }

  async findGroupsWithUpcomingDeadline(
    userId: string,
    maxTargetDate: Date,
  ): Promise<NotificationGroupDeadlineCandidate[]> {
    const rows = await this.prisma.group.findMany({
      where: {
        status: "ACTIVE",
        targetDate: { not: null, lte: maxTargetDate },
        members: {
          some: {
            userId,
            status: "ACCEPTED",
          },
        },
      },
      select: {
        id: true,
        name: true,
        targetDate: true,
      },
    });

    return rows
      .filter((row): row is typeof row & { targetDate: Date } => row.targetDate !== null)
      .map((row) => ({
        id: row.id,
        name: row.name,
        targetDate: row.targetDate,
      }));
  }

  async findPendingTransactionsDueUpTo(
    userId: string,
    todayEndUtc: Date,
  ): Promise<NotificationPendingTransactionCandidate[]> {
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        status: "PENDING",
        deletedAt: null,
        transactionDate: { lte: todayEndUtc },
      },
      select: {
        id: true,
        description: true,
        amount: true,
        transactionDate: true,
      },
      take: 100,
      orderBy: { transactionDate: "asc" },
    });

    return rows.map((row) => ({
      id: row.id,
      description: row.description,
      amount: Number(row.amount),
      transactionDate: row.transactionDate,
    }));
  }

  async findBudgetUsageForCategoryAndCompetence(
    userId: string,
    categoryId: string,
    year: number,
    month: number,
  ): Promise<NotificationBudgetUsageSnapshot | null> {
    const budget = await this.prisma.budget.findFirst({
      where: { userId, categoryId, year, month },
      include: {
        category: { select: { name: true } },
      },
    });
    if (!budget) {
      return null;
    }

    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));

    const agg = await this.prisma.transaction.aggregate({
      where: {
        userId,
        categoryId,
        type: "EXPENSE",
        status: "CONFIRMED",
        deletedAt: null,
        transactionDate: { gte: start, lt: end },
      },
      _sum: { amount: true },
    });

    const limitAmount = Number(budget.limitAmount);
    const spentAmount = Number(agg._sum.amount ?? 0);
    const usagePercentage =
      limitAmount > 0 ? Math.round((spentAmount / limitAmount) * 10000) / 100 : 0;

    return {
      budgetId: budget.id,
      categoryId,
      categoryName: budget.category.name,
      year,
      month,
      limitAmount,
      spentAmount,
      usagePercentage,
    };
  }
}
