export const LOG_MODULES = [
  "http",
  "server",
  "database",
  "admin",
  "auth",
  "accounts",
  "categories",
  "transactions",
  "recurring-transactions",
  "budgets",
  "dashboard",
  "friendships",
  "notifications",
  "observability",
  "users",
] as const;

export type LogModule = (typeof LOG_MODULES)[number];

export type LogEvent =
  | "http.request.completed"
  | "http.request.aborted"
  | "http.request.failed"
  | "server.started"
  | "server.failed"
  | "database.seed.completed"
  | "database.seed.failed"
  | "database.reset.completed"
  | "database.reset.failed"
  | "users.profile-image.uploaded"
  | "users.account.deactivated"
  | "users.account.reactivated"
  | "users.onboarding.updated"
  | "users.purge_inactive.started"
  | "users.purge_inactive.storage_deferred"
  | "users.purge_inactive.db_failed"
  | "users.purge_inactive.email_failed"
  | "users.purge_inactive.completed"
  | "users.purge_inactive.manual_failed"
  | "users.purge_scheduler.started"
  | "users.purge_scheduler.failed"
  | "auth.password-reset.requested"
  | "auth.password-reset.email-failed"
  | "auth.password-reset.completed"
  | "auth.password-reset.notification-failed"
  | "auth.account-reactivation.requested"
  | "auth.account-reactivation.email-failed"
  | "auth.account-reactivation.completed"
  | "auth.mfa.requested"
  | "auth.mfa.email-failed"
  | "auth.mfa.validated"
  | "auth.access-invite.sent"
  | "auth.access-invite.email-failed"
  | "auth.oauth.authenticated"
  | "auth.oauth.onboarding"
  | "auth.oauth.failed"
  | "accounts.created"
  | "accounts.updated"
  | "accounts.deactivated"
  | "accounts.reactivated"
  | "accounts.deleted"
  | "categories.created"
  | "categories.updated"
  | "categories.deactivated"
  | "categories.reactivated"
  | "categories.deleted"
  | "transactions.created"
  | "transactions.confirmed"
  | "transactions.deleted"
  | "friendships.request.email-sent"
  | "friendships.request.email-failed"
  | "budgets.created"
  | "budgets.copied"
  | "budgets.updated"
  | "budgets.deleted"
  | "budgets.auto_renewed"
  | "budgets.auto_renewal.user_failed"
  | "budgets.auto_renewal.batch_completed"
  | "budgets.auto_renewal.fallback_failed"
  | "budgets.auto_renewal.scheduler.started"
  | "budgets.auto_renewal.scheduler.failed"
  | "dashboard.queried"
  | "recurring_transactions.created"
  | "recurring_transactions.updated"
  | "recurring_transactions.deactivated"
  | "recurring_transactions.reactivated"
  | "recurring_transactions.deleted"
  | "recurring_transactions.processed_now"
  | "recurring_transactions.batch.started"
  | "recurring_transactions.batch.completed"
  | "recurring_transactions.rule.failed"
  | "recurring_transactions.scheduler.started"
  | "recurring_transactions.scheduler.failed"
  | "recurring_transactions.process_due.manual_failed"
  | "notifications.emit-failed"
  | "notifications.time-eval-failed"
  | "notifications.preferences.updated"
  | "observability.failure_record.failed"
  | "admin.audit.write_failed"
  | "admin.action.executed";

export interface ApprovedLogContext {
  operation?: string;
  count?: number;
  userId?: string;
  challengeId?: string;
  accountId?: string;
  categoryId?: string;
  transactionId?: string;
  recurringTransactionId?: string;
  budgetId?: string;
}

export interface LogHttp {
  method: string;
  route: string;
  statusCode: number;
}

export interface LogInput {
  event: LogEvent;
  module: LogModule;
  message: string;
  requestId?: string;
  context?: ApprovedLogContext;
  http?: LogHttp;
  error?: unknown;
  date?: Date;
}

export interface AppLogger {
  debug(input: LogInput): void;
  info(input: LogInput): void;
  warn(input: LogInput): void;
  error(input: LogInput): void;
  fatal(input: LogInput): void;
  close(): Promise<void>;
}

const ignoreLog = (_input: LogInput): void => undefined;

export const noopLogger: AppLogger = {
  debug: ignoreLog,
  info: ignoreLog,
  warn: ignoreLog,
  error: ignoreLog,
  fatal: ignoreLog,
  close: async () => undefined,
};
