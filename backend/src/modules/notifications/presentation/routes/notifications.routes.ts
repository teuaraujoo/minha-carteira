import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { NotificationsService } from "../../application/services/notifications.service.js";
import { NotificationsController } from "../controllers/notifications.controller.js";

export function createNotificationsRouter(
  notificationsService: NotificationsService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: string[],
): Router {
  const router = Router();
  const controller = new NotificationsController(notificationsService);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const validateCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));

  router.get("/", authenticate, controller.list);
  router.get("/preferences", authenticate, controller.getPreferences);
  router.patch("/preferences", authenticate, validateCsrf, controller.updatePreferences);
  router.post("/read-all", authenticate, validateCsrf, controller.markAllAsRead);
  router.patch("/:notificationId/read", authenticate, validateCsrf, controller.markAsRead);
  router.delete("/:notificationId", authenticate, validateCsrf, controller.remove);

  return router;
}
