import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { GroupsService } from "../../application/services/groups.service.js";
import { GroupsController } from "../controllers/groups.controller.js";

export function createGroupsRouter(
  groupsService: GroupsService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: string[],
): Router {
  const router = Router();
  const controller = new GroupsController(groupsService);
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const validateCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));

  router.post("/", authenticate, validateCsrf, (request, response) => controller.create(request, response));
  router.post("/from-goal", authenticate, validateCsrf, (request, response) =>
    controller.createFromGoal(request, response),
  );
  router.get("/", authenticate, (request, response) => controller.list(request, response));
  router.get("/invites", authenticate, (request, response) => controller.listInvites(request, response));
  router.get("/:groupId", authenticate, (request, response) => controller.getById(request, response));
  router.patch("/:groupId", authenticate, validateCsrf, (request, response) => controller.update(request, response));
  router.post("/:groupId/invites", authenticate, validateCsrf, (request, response) => controller.invite(request, response));
  router.patch("/:groupId/invites/accept", authenticate, validateCsrf, (request, response) => controller.acceptInvite(request, response));
  router.patch("/:groupId/invites/decline", authenticate, validateCsrf, (request, response) => controller.declineInvite(request, response));
  router.patch("/:groupId/leave", authenticate, validateCsrf, (request, response) => controller.leave(request, response));
  router.delete("/:groupId/members/:memberId", authenticate, validateCsrf, (request, response) => controller.removeMember(request, response));
  router.post("/:groupId/contributions", authenticate, validateCsrf, (request, response) => controller.contribute(request, response));
  router.get("/:groupId/contributions", authenticate, (request, response) => controller.listContributions(request, response));

  return router;
}
