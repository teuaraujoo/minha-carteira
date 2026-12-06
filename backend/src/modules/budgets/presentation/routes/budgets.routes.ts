import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { BudgetsService } from "../../application/services/budgets.service.js";
import { BudgetsController } from "../controllers/budgets.controller.js";

export function createBudgetsRouter(
  budgetsService: BudgetsService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: readonly string[],
): Router {
  const router = Router();
  const controller = new BudgetsController(budgetsService);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const requireCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));

  router.use(authenticate);

  router.get("/", controller.list);
  router.post("/", requireCsrf, controller.create);
  router.post("/copy-previous", requireCsrf, controller.copyPrevious);
  router.get("/:budgetId", controller.getById);
  router.patch("/:budgetId", requireCsrf, controller.update);
  router.delete("/:budgetId", requireCsrf, controller.delete);

  return router;
}
