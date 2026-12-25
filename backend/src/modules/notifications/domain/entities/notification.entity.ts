import {
  NotificationCategory,
  type NotificationActionType,
  type NotificationType,
} from "../enums/notification.enums.js";

export interface NotificationProps {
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
  readAt: Date | null;
  createdAt: Date;
}

export class Notification {
  readonly id: string;
  readonly userId: string;
  readonly category: NotificationCategory;
  readonly type: NotificationType;
  readonly title: string;
  readonly message: string;
  readonly actionUrl: string | null;
  readonly actionType: NotificationActionType | null;
  readonly actionEntityId: string | null;
  readonly actionResolved: boolean;
  readonly metadata: Record<string, unknown> | null;
  readonly dedupeKey: string | null;
  readonly readAt: Date | null;
  readonly createdAt: Date;

  constructor(props: NotificationProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.category = props.category;
    this.type = props.type;
    this.title = props.title;
    this.message = props.message;
    this.actionUrl = props.actionUrl;
    this.actionType = props.actionType;
    this.actionEntityId = props.actionEntityId;
    this.actionResolved = props.actionResolved;
    this.metadata = props.metadata;
    this.dedupeKey = props.dedupeKey;
    this.readAt = props.readAt;
    this.createdAt = props.createdAt;
  }
}

export interface NotificationPreferenceProps {
  userId: string;
  socialEnabled: boolean;
  goalsGroupsEnabled: boolean;
  financeEnabled: boolean;
  securityEnabled: boolean;
  soundEnabled: boolean;
  updatedAt: Date;
}

export class NotificationPreference {
  readonly userId: string;
  readonly socialEnabled: boolean;
  readonly goalsGroupsEnabled: boolean;
  readonly financeEnabled: boolean;
  readonly securityEnabled: boolean;
  readonly soundEnabled: boolean;
  readonly updatedAt: Date;

  constructor(props: NotificationPreferenceProps) {
    this.userId = props.userId;
    this.socialEnabled = props.socialEnabled;
    this.goalsGroupsEnabled = props.goalsGroupsEnabled;
    this.financeEnabled = props.financeEnabled;
    this.securityEnabled = props.securityEnabled;
    this.soundEnabled = props.soundEnabled;
    this.updatedAt = props.updatedAt;
  }

  static createDefault(userId: string, now: Date = new Date()): NotificationPreference {
    return new NotificationPreference({
      userId,
      socialEnabled: true,
      goalsGroupsEnabled: true,
      financeEnabled: true,
      securityEnabled: true,
      soundEnabled: true,
      updatedAt: now,
    });
  }

  isCategoryEnabled(category: NotificationCategory): boolean {
    switch (category) {
      case NotificationCategory.SOCIAL:
        return this.socialEnabled;
      case NotificationCategory.GOALS_GROUPS:
        return this.goalsGroupsEnabled;
      case NotificationCategory.FINANCE:
        return this.financeEnabled;
      case NotificationCategory.SECURITY:
        return this.securityEnabled;
    }
  }
}
