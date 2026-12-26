"use client";

import { apiRequest } from "@/services/api-client";

export type NotificationCategory = "SOCIAL" | "GOALS_GROUPS" | "FINANCE" | "SECURITY";

export type NotificationType =
  | "FRIEND_REQUEST_RECEIVED"
  | "FRIEND_REQUEST_ACCEPTED"
  | "GROUP_INVITE_RECEIVED"
  | "GROUP_CONTRIBUTION_RECEIVED"
  | "GOAL_DEADLINE_APPROACHING"
  | "GROUP_DEADLINE_APPROACHING"
  | "GOAL_COMPLETED"
  | "CONTRIBUTION_REVERSED"
  | "BUDGET_WARNING_80"
  | "BUDGET_EXCEEDED_100"
  | "TRANSACTION_PENDING_DUE"
  | "RECURRING_TRANSACTION_GENERATED"
  | "PASSWORD_CHANGED";

export type NotificationActionType = "FRIEND_REQUEST" | "GROUP_INVITE";

export interface PaginationMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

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

export interface UpdateNotificationPreferencesPayload {
  socialEnabled?: boolean;
  goalsGroupsEnabled?: boolean;
  financeEnabled?: boolean;
  securityEnabled?: boolean;
  soundEnabled?: boolean;
}

export const notificationsService = {
  async listNotifications(
    page = 1,
    pageSize = 20,
    unreadOnly?: boolean,
  ): Promise<{ data: NotificationListDataDto; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<NotificationListDataDto, PaginationMetaDto>(
      "/api/v1/notifications",
      {
        query: {
          page,
          pageSize,
          ...(unreadOnly !== undefined ? { unreadOnly: String(unreadOnly) } : {}),
        },
      },
    );
    return { data, meta };
  },

  async markAsRead(notificationId: string): Promise<NotificationDto> {
    const { data } = await apiRequest<NotificationDto>(
      `/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: "PATCH",
      },
    );
    return data;
  },

  async markAllAsRead(): Promise<{ updatedCount: number }> {
    const { data } = await apiRequest<{ updatedCount: number }>(
      "/api/v1/notifications/read-all",
      {
        method: "POST",
      },
    );
    return data;
  },

  async deleteNotification(notificationId: string): Promise<void> {
    await apiRequest<void>(
      `/api/v1/notifications/${encodeURIComponent(notificationId)}`,
      {
        method: "DELETE",
      },
    );
  },

  async getPreferences(): Promise<NotificationPreferencesDto> {
    const { data } = await apiRequest<NotificationPreferencesDto>(
      "/api/v1/notifications/preferences",
    );
    return data;
  },

  async updatePreferences(
    payload: UpdateNotificationPreferencesPayload,
  ): Promise<NotificationPreferencesDto> {
    const { data } = await apiRequest<NotificationPreferencesDto>(
      "/api/v1/notifications/preferences",
      {
        method: "PATCH",
        body: payload,
      },
    );
    return data;
  },
};
