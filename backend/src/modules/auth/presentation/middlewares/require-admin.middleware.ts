import type { RequestHandler } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { UserRoles } from "../../../users/domain/enums/users.enums.js";

/**
 * Middleware de autorização administrativa. Deve ser executado após `authenticate`.
 */
export function createRequireAdminMiddleware(): RequestHandler {
  return (request, _response, next) => {
    if (request.auth?.role !== UserRoles.ADMIN) {
      next(
        new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Acesso restrito a administradores.",
        }),
      );
      return;
    }

    next();
  };
}
