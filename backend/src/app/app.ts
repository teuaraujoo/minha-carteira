import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { AppLogger } from "../shared/application/logging/app-logger.js";
import { LogContext } from "../shared/infrastructure/logging/log-context.js";
import {
  bodyParserErrorHandler,
  createErrorHandler,
  JSON_BODY_LIMIT,
  notFoundHandler,
  terminateStartedResponse,
} from "../shared/presentation/middlewares/error-middleware.js";
import { createRequestLoggingMiddleware } from "../shared/presentation/middlewares/request-logging-middleware.js";
import {
  createSwaggerRouter,
  isSwaggerEnabledForEnvironment,
} from "../shared/presentation/docs/swagger.routes.js";
import type { Router } from "express";

export interface CreateAppOptions {
  logger: AppLogger;
  authRouter: Router;
  usersRouter: Router;
  accountsRouter?: Router;
  categoriesRouter?: Router;
  transactionsRouter?: Router;
  goalsRouter?: Router;
  budgetsRouter?: Router;
  dashboardRouter?: Router;
  friendshipsRouter?: Router;
  groupsRouter?: Router;
  recurringTransactionsRouter?: Router;
  notificationsRouter?: Router;
  adminRouter?: Router;
  allowedOrigins: string[];
  enableSwagger?: boolean;
}

export function createApp(options: CreateAppOptions) {
  const app = express();
  const logContext = new LogContext(options.logger);
  const allowedOrigins = new Set(options.allowedOrigins);

  app.use(createRequestLoggingMiddleware(logContext));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());
  app.use(helmet());
  app.use(compression());
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
      credentials: true,
    }),
  );

  app.use("/api/v1/auth", options.authRouter);
  app.use("/api/v1/users", options.usersRouter);
  if (options.accountsRouter) {
    app.use("/api/v1/accounts", options.accountsRouter);
  }
  if (options.categoriesRouter) {
    app.use("/api/v1/categories", options.categoriesRouter);
  }
  if (options.transactionsRouter) {
    app.use("/api/v1/transactions", options.transactionsRouter);
  }
  if (options.goalsRouter) {
    app.use("/api/v1/goals", options.goalsRouter);
  }
  if (options.budgetsRouter) {
    app.use("/api/v1/budgets", options.budgetsRouter);
  }
  if (options.dashboardRouter) {
    app.use("/api/v1/dashboard", options.dashboardRouter);
  }
  if (options.friendshipsRouter) {
    app.use("/api/v1/friendships", options.friendshipsRouter);
  }
  if (options.groupsRouter) {
    app.use("/api/v1/groups", options.groupsRouter);
  }
  if (options.recurringTransactionsRouter) {
    app.use("/api/v1/recurring-transactions", options.recurringTransactionsRouter);
  }
  if (options.notificationsRouter) {
    app.use("/api/v1/notifications", options.notificationsRouter);
  }
  if (options.adminRouter) {
    app.use("/api/v1/admin", options.adminRouter);
  }

  app.get("/", (_request, response) => {
    response.status(200).send("Hello, World!");
  });

  app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  const swaggerEnabled =
    options.enableSwagger ?? isSwaggerEnabledForEnvironment(process.env.NODE_ENV);
  if (swaggerEnabled) {
    app.use("/api/docs", createSwaggerRouter());
  }

  app.use(bodyParserErrorHandler);
  app.use(notFoundHandler);
  app.use(createErrorHandler(logContext));
  app.use(terminateStartedResponse);

  return app;
}
