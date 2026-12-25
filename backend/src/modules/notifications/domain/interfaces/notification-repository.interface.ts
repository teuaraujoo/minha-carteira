import type { Notification, NotificationPreference } from "../entities/notification.entity.js";
import type {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../enums/notification.enums.js";

export interface CreateNotificationRecordInput {
  id: string;
  userId: string;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl: string | null;
  actionType: NotificationActionType | null;
  actionEntityId: string | null;
  actionResolved?: boolean;
  metadata: Record<string, unknown> | null;
  dedupeKey: string | null;
}

export interface UpdateNotificationPreferencePatch {
  socialEnabled?: boolean;
  goalsGroupsEnabled?: boolean;
  financeEnabled?: boolean;
  securityEnabled?: boolean;
  soundEnabled?: boolean;
}

export interface NotificationGoalDeadlineCandidate {
  id: string;
  name: string;
  targetDate: Date;
  status: string;
}

export interface NotificationGroupDeadlineCandidate {
  id: string;
  name: string;
  targetDate: Date;
}

export interface NotificationPendingTransactionCandidate {
  id: string;
  description: string;
  amount: number;
  transactionDate: Date;
}

export interface NotificationBudgetUsageSnapshot {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  year: number;
  month: number;
  limitAmount: number;
  spentAmount: number;
  usagePercentage: number;
}

export interface INotificationRepository {
  create(input: CreateNotificationRecordInput): Promise<Notification | null>;
  createManyIgnoreDuplicates(inputs: CreateNotificationRecordInput[]): Promise<number>;
  listByUser(params: {
    userId: string;
    unreadOnly?: boolean;
    offset: number;
    limit: number;
  }): Promise<{ items: Notification[]; total: number; unreadCount: number }>;
  markAsRead(id: string, userId: string, readAt: Date): Promise<Notification | null>;
  markAllAsRead(userId: string, readAt: Date): Promise<number>;
  deleteByIdAndUser(id: string, userId: string): Promise<boolean>;
  resolveActionNotifications(params: {
    userId: string;
    actionType: NotificationActionType;
    actionEntityId: string;
    resolvedAt: Date;
  }): Promise<number>;
  getPreferences(userId: string): Promise<NotificationPreference>;
  upsertPreferences(
    userId: string,
    patch: UpdateNotificationPreferencePatch,
  ): Promise<NotificationPreference>;
  findGoalsWithUpcomingDeadline(
    userId: string,
    maxTargetDate: Date,
  ): Promise<NotificationGoalDeadlineCandidate[]>;
  findGroupsWithUpcomingDeadline(
    userId: string,
    maxTargetDate: Date,
  ): Promise<NotificationGroupDeadlineCandidate[]>;
  findPendingTransactionsDueUpTo(
    userId: string,
    todayEndUtc: Date,
  ): Promise<NotificationPendingTransactionCandidate[]>;
  findBudgetUsageForCategoryAndCompetence(
    userId: string,
    categoryId: string,
    year: number,
    month: number,
  ): Promise<NotificationBudgetUsageSnapshot | null>;
}
