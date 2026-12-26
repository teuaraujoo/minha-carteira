import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { RecurringTransactionsService } from "../../application/services/recurring-transactions.service.js";
import { RecurringTransactionsController } from "../controllers/recurring-transactions.controller.js";

export function createRecurringTransactionsRouter(
  recurringTransactionsService: RecurringTransactionsService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: readonly string[],
): Router {
  const router = Router();
  const controller = new RecurringTransactionsController(recurringTransactionsService);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const requireCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));

  router.use(authenticate);

  router.get("/", controller.list);
  router.post("/", requireCsrf, controller.create);
  router.get("/:recurringId", controller.getById);
  router.patch("/:recurringId", requireCsrf, controller.update);
  router.patch("/:recurringId/deactivate", requireCsrf, controller.deactivate);
  router.patch("/:recurringId/reactivate", requireCsrf, controller.reactivate);
  router.post("/:recurringId/process-now", requireCsrf, controller.processNow);
  router.delete("/:recurringId", requireCsrf, controller.delete);

  return router;
}
