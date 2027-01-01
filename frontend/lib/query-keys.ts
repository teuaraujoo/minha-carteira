import type {
  ListAdminAuditLogsParams,
  ListAdminDefaultCategoriesParams,
  ListAdminFailuresParams,
  ListAdminInvitesParams,
  ListAdminRecurringHealthParams,
  ListAdminUsersParams,
} from "@/services/admin.service";
import type { ListBudgetsParams } from "@/services/budgets.service";
import type { GoalStatus } from "@/services/goals.service";
import type { ListRecurringTransactionsParams } from "@/services/recurring-transactions.service";
import type { ListTransactionsParams } from "@/services/transactions.service";

export const queryKeys = {
  me: ["users", "me"] as const,
  onboarding: ["users", "me", "onboarding"] as const,
  accounts: {
    all: ["accounts"] as const,
    list: ["accounts", "list"] as const,
    detail: (accountId: string, month?: string) =>
      ["accounts", "detail", accountId, month ?? "current"] as const,
  },
  categories: {
    all: ["categories"] as const,
    list: ["categories", "list"] as const,
  },
  transactions: {
    all: ["transactions"] as const,
    list: (params: ListTransactionsParams = {}) =>
      ["transactions", "list", params] as const,
  },
  recurringTransactions: {
    all: ["recurring-transactions"] as const,
    list: (params: ListRecurringTransactionsParams = {}) =>
      ["recurring-transactions", "list", params] as const,
  },
  budgets: {
    all: ["budgets"] as const,
    list: (params: ListBudgetsParams = {}) =>
      ["budgets", "list", params] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    preferences: ["notifications", "preferences"] as const,
  },
  dashboard: {
    all: ["dashboard"] as const,
    byCompetence: (competence: string, months: number) =>
      ["dashboard", competence, months] as const,
  },
  goals: {
    all: ["goals"] as const,
    list: (status: "ALL" | GoalStatus = "ALL") =>
      ["goals", "list", status] as const,
  },
  groups: {
    all: ["groups"] as const,
    list: ["groups", "list"] as const,
    invites: ["groups", "invites"] as const,
  },
  friendships: {
    all: ["friendships"] as const,
    friends: ["friendships", "friends"] as const,
    received: ["friendships", "received"] as const,
    sent: ["friendships", "sent"] as const,
    blocked: ["friendships", "blocked"] as const,
  },
  admin: {
    all: ["admin"] as const,
    overview: ["admin", "overview"] as const,
    settings: ["admin", "settings"] as const,
    invites: (params: ListAdminInvitesParams = {}) =>
      ["admin", "invites", params] as const,
    users: (params: ListAdminUsersParams = {}) =>
      ["admin", "users", params] as const,
    userDetail: (userId: string) => ["admin", "users", "detail", userId] as const,
    failures: (params: ListAdminFailuresParams = {}) =>
      ["admin", "failures", params] as const,
    failureDetail: (failureId: string) =>
      ["admin", "failures", "detail", failureId] as const,
    recurringHealth: (params: ListAdminRecurringHealthParams = {}) =>
      ["admin", "recurring-health", params] as const,
    defaultCategories: (params: ListAdminDefaultCategoriesParams = {}) =>
      ["admin", "default-categories", params] as const,
    auditLogs: (params: ListAdminAuditLogsParams = {}) =>
      ["admin", "audit-logs", params] as const,
  },
} as const;
