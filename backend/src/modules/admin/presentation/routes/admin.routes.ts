import { Router } from "express";
import type { JwtProvider } from "../../../auth/application/contracts/auth.contracts.js";
import type { IRefreshTokenRepository } from "../../../auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { createAuthenticationMiddleware } from "../../../auth/presentation/middlewares/authentication.middleware.js";
import { createCsrfValidationMiddleware } from "../../../auth/presentation/middlewares/csrf.middleware.js";
import { createRequireAdminMiddleware } from "../../../auth/presentation/middlewares/require-admin.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../../auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../../users/application/services/users.service.js";
import type { AdminService } from "../../application/services/admin.service.js";
import { AdminController } from "../controllers/admin.controller.js";

export function createAdminRouter(
  adminService: AdminService,
  jwtProvider: JwtProvider,
  refreshTokenRepository: IRefreshTokenRepository,
  userService: UserService,
  allowedOrigins: string[],
): Router {
  const router = Router();
  const controller = new AdminController(adminService);
  const validateCsrf = createCsrfValidationMiddleware(new Set(allowedOrigins));
  const authenticate = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (request) => request.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const requireAdmin = createRequireAdminMiddleware();

  router.use(authenticate, requireAdmin);

  // 1. Visão Geral
  router.get("/overview", (req, res) => controller.getOverview(req, res));

  // 2. Configurações e Convites
  router.get("/settings", (req, res) => controller.getSettings(req, res));
  router.patch("/settings/invite-only", validateCsrf, (req, res) =>
    controller.updateInviteOnlySetting(req, res),
  );
  router.get("/invites", (req, res) => controller.listInvites(req, res));
  router.post("/invites", validateCsrf, (req, res) =>
    controller.createInvite(req, res),
  );
  router.post("/invites/:inviteId/resend", validateCsrf, (req, res) =>
    controller.resendInvite(req, res),
  );
  router.post("/invites/:inviteId/revoke", validateCsrf, (req, res) =>
    controller.revokeInvite(req, res),
  );

  // 3. Gestão de Usuários e Capabilities
  router.get("/users", (req, res) => controller.listUsers(req, res));
  router.get("/users/:userId", (req, res) => controller.getUserDetail(req, res));
  router.post("/users/:userId/deactivate", validateCsrf, (req, res) =>
    controller.deactivateUser(req, res),
  );
  router.post("/users/:userId/reactivate", validateCsrf, (req, res) =>
    controller.reactivateUser(req, res),
  );
  router.post("/users/:userId/revoke-sessions", validateCsrf, (req, res) =>
    controller.revokeUserSessions(req, res),
  );
  router.patch("/users/:userId/capabilities", validateCsrf, (req, res) =>
    controller.updateUserCapabilities(req, res),
  );

  // 4. Central de Falhas e Operação de Jobs
  router.get("/failures", (req, res) => controller.listFailures(req, res));
  router.get("/failures/:failureId", (req, res) =>
    controller.getFailureById(req, res),
  );
  router.patch("/failures/:failureId/resolve", validateCsrf, (req, res) =>
    controller.resolveFailure(req, res),
  );
  router.patch("/failures/:failureId/reopen", validateCsrf, (req, res) =>
    controller.reopenFailure(req, res),
  );
  router.get("/recurring-health", (req, res) =>
    controller.listRecurringHealth(req, res),
  );
  router.post("/jobs/recurring/run", validateCsrf, (req, res) =>
    controller.runRecurringJobNow(req, res),
  );
  router.post("/jobs/purge-inactive/run", validateCsrf, (req, res) =>
    controller.runPurgeInactiveJobNow(req, res),
  );

  // 5. Categorias Padrão
  router.get("/default-categories", (req, res) =>
    controller.listDefaultCategories(req, res),
  );
  router.post("/default-categories", validateCsrf, (req, res) =>
    controller.createDefaultCategory(req, res),
  );
  router.patch("/default-categories/:categoryId", validateCsrf, (req, res) =>
    controller.updateDefaultCategory(req, res),
  );
  router.patch("/default-categories/:categoryId/status", validateCsrf, (req, res) =>
    controller.updateDefaultCategoryStatus(req, res),
  );

  // 6. Auditoria Administrativa
  router.get("/audit-logs", (req, res) => controller.listAuditLogs(req, res));

  return router;
}
