import type { GoalStatus } from "@/services/goals.service";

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
  friendships: {
    all: ["friendships"] as const,
    friends: ["friendships", "friends"] as const,
    received: ["friendships", "received"] as const,
    sent: ["friendships", "sent"] as const,
    blocked: ["friendships", "blocked"] as const,
  },
} as const;
