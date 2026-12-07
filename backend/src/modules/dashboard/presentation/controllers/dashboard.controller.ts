import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { DashboardService } from "../../application/services/dashboard.service.js";
import { dashboardQuerySchema } from "../schemas/dashboard.schemas.js";

export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  get = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const parsedQuery = dashboardQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Parâmetros de consulta do dashboard inválidos.",
        cause: parsedQuery.error,
      });
    }

    const dashboard = await this.dashboardService.getDashboard({
      userId,
      ...(parsedQuery.data.competence !== undefined
        ? { competence: parsedQuery.data.competence }
        : {}),
      ...(parsedQuery.data.months !== undefined ? { months: parsedQuery.data.months } : {}),
    });

    sendSuccess(response, dashboard);
  };
}

function requireUserId(request: Request): string {
  const userId = request.auth?.userId;
  if (!userId) {
    throw new AppError({
      status: 401,
      code: ErrorCode.UNAUTHORIZED,
      message: "Autenticação inválida ou expirada.",
    });
  }
  return userId;
}
