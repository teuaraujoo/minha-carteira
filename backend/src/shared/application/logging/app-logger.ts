export const LOG_MODULES = [
  "http",
  "server",
  "database",
  "auth",
  "accounts",
  "categories",
  "transactions",
  "recurring-transactions",
  "budgets",
  "dashboard",
  "friendships",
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
  | "recurring_transactions.created"
  | "recurring_transactions.updated"
  | "recurring_transactions.deactivated"
  | "recurring_transactions.reactivated"
  | "recurring_transactions.deleted"
  | "budgets.created"
  | "budgets.copied"
  | "budgets.updated"
  | "budgets.deleted"
  | "dashboard.queried"
  | "friendships.request.email-sent"
  | "friendships.request.email-failed";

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
