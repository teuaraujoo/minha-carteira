import type {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../../domain/enums/notification.enums.js";

export interface NotificationDto {
  id: string;
  userId: string;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl: string | null;
  actionType: NotificationActionType | null;
  actionEntityId: string | null;
  actionResolved: boolean;
  metadata: Record<string, unknown> | null;
  dedupeKey: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListDataDto {
  items: NotificationDto[];
  unreadCount: number;
}

export interface NotificationPreferencesDto {
  socialEnabled: boolean;
  goalsGroupsEnabled: boolean;
  financeEnabled: boolean;
  securityEnabled: boolean;
  soundEnabled: boolean;
  updatedAt: string;
}

export interface EmitNotificationInput {
  userId: string;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionType?: NotificationActionType | null;
  actionEntityId?: string | null;
  metadata?: Record<string, unknown> | null;
  dedupeKey?: string | null;
}
