import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { GoalsService } from "../../application/services/goals.service.js";
import { GoalsController } from "../controllers/goals.controller.js";

export function createGoalsRouter(
  goalsService: GoalsService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: string[],
): Router {
  const router = Router();
  const controller = new GoalsController(goalsService);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const validateCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));

  router.post("/", authenticate, validateCsrf, (request, response) =>
    controller.create(request, response),
  );
  router.get("/", authenticate, (request, response) => controller.list(request, response));
  router.get("/:goalId", authenticate, (request, response) => controller.getById(request, response));
  router.patch("/:goalId", authenticate, validateCsrf, (request, response) =>
    controller.update(request, response),
  );
  router.delete("/:goalId", authenticate, validateCsrf, (request, response) =>
    controller.delete(request, response),
  );
  router.post("/:goalId/contributions", authenticate, validateCsrf, (request, response) =>
    controller.contribute(request, response),
  );
  router.get("/:goalId/contributions", authenticate, (request, response) =>
    controller.listContributions(request, response),
  );
  router.post(
    "/:goalId/contributions/:contributionId/reverse",
    authenticate,
    validateCsrf,
    (request, response) => controller.reverseContribution(request, response),
  );

  return router;
}
