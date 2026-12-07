export const DashboardPendingDueState = {
  OVERDUE: "OVERDUE",
  TODAY: "TODAY",
  UPCOMING: "UPCOMING",
} as const;

export type DashboardPendingDueState =
  (typeof DashboardPendingDueState)[keyof typeof DashboardPendingDueState];
