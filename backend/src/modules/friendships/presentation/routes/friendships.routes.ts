import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { FriendshipsService } from "../../application/services/friendships.service.js";
import { FriendshipsController } from "../controllers/friendships.controller.js";

export function createFriendshipsRouter(
  friendshipsService: FriendshipsService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: string[],
): Router {
  const router = Router();
  const controller = new FriendshipsController(friendshipsService);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const validateCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));

  router.get("/users/search", authenticate, (request, response) => controller.searchUsers(request, response));
  router.get("/", authenticate, (request, response) => controller.listAccepted(request, response));
  router.get("/requests/received", authenticate, (request, response) => controller.listReceived(request, response));
  router.get("/requests/sent", authenticate, (request, response) => controller.listSent(request, response));
  router.get("/blocked", authenticate, (request, response) => controller.listBlocked(request, response));
  router.post("/", authenticate, validateCsrf, (request, response) => controller.sendRequest(request, response));
  router.patch("/:friendshipId/accept", authenticate, validateCsrf, (request, response) => controller.accept(request, response));
  router.patch("/:friendshipId/decline", authenticate, validateCsrf, (request, response) => controller.decline(request, response));
  router.patch("/:friendshipId/block", authenticate, validateCsrf, (request, response) => controller.block(request, response));
  router.delete("/:friendshipId", authenticate, validateCsrf, (request, response) => controller.remove(request, response));

  return router;
}
