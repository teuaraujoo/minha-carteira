import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import { sendCreated, sendNoContent, sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { BudgetsService } from "../../application/services/budgets.service.js";
import {
  budgetIdParamSchema,
  copyPreviousMonthBudgetsSchema,
  createBudgetSchema,
  listBudgetsQuerySchema,
  updateBudgetSchema,
} from "../schemas/budgets.schemas.js";

export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  create = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const parsedBody = createBudgetSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw validationError("Dados de criação do orçamento inválidos.", parsedBody.error);
    }

    const created = await this.budgetsService.createBudget({
      userId,
      categoryId: parsedBody.data.categoryId,
      year: parsedBody.data.year,
      month: parsedBody.data.month,
      limitAmount: parsedBody.data.limitAmount,
      ...(parsedBody.data.notes !== undefined ? { notes: parsedBody.data.notes } : {}),
      ...(parsedBody.data.autoRenew !== undefined
        ? { autoRenew: parsedBody.data.autoRenew }
        : {}),
    });

    sendCreated(response, created);
  };

  list = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const pagination = parsePagination({
      page: request.query.page,
      pageSize: request.query.pageSize,
    });

    const parsedQuery = listBudgetsQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      throw validationError("Parâmetros de filtro ou ordenação dos orçamentos inválidos.", parsedQuery.error);
    }

    const result = await this.budgetsService.listBudgets({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
      ...(parsedQuery.data.year !== undefined ? { year: parsedQuery.data.year } : {}),
      ...(parsedQuery.data.month !== undefined ? { month: parsedQuery.data.month } : {}),
      ...(parsedQuery.data.alertStatus !== undefined
        ? { alertStatus: parsedQuery.data.alertStatus }
        : {}),
      ...(parsedQuery.data.search !== undefined && parsedQuery.data.search.length > 0
        ? { search: parsedQuery.data.search }
        : {}),
      ...(parsedQuery.data.sortBy !== undefined ? { sortBy: parsedQuery.data.sortBy } : {}),
      ...(parsedQuery.data.sortOrder !== undefined ? { sortOrder: parsedQuery.data.sortOrder } : {}),
    });

    sendSuccess(response, result.items, result.meta);
  };

  copyPrevious = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const parsedBody = copyPreviousMonthBudgetsSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw validationError("Competência de destino para cópia de orçamentos inválida.", parsedBody.error);
    }

    const result = await this.budgetsService.copyPreviousMonthBudgets({
      userId,
      year: parsedBody.data.year,
      month: parsedBody.data.month,
    });

    sendSuccess(response, result);
  };

  getById = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const budgetId = parseBudgetIdParam(request);
    const budget = await this.budgetsService.getBudgetById({ userId, budgetId });
    sendSuccess(response, budget);
  };

  update = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const budgetId = parseBudgetIdParam(request);
    const parsedBody = updateBudgetSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw validationError("Dados de atualização do orçamento inválidos.", parsedBody.error);
    }

    const updated = await this.budgetsService.updateBudget({
      userId,
      budgetId,
      ...(parsedBody.data.limitAmount !== undefined
        ? { limitAmount: parsedBody.data.limitAmount }
        : {}),
      ...(parsedBody.data.notes !== undefined ? { notes: parsedBody.data.notes } : {}),
      ...(parsedBody.data.autoRenew !== undefined
        ? { autoRenew: parsedBody.data.autoRenew }
        : {}),
    });

    sendSuccess(response, updated);
  };

  delete = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const budgetId = parseBudgetIdParam(request);
    await this.budgetsService.deleteBudget({ userId, budgetId });
    sendNoContent(response);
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

function parseBudgetIdParam(request: Request): string {
  const parsed = budgetIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    throw validationError("ID do orçamento inválido.", parsed.error);
  }
  return parsed.data.budgetId;
}

function validationError(message: string, cause: unknown): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    cause,
  });
}
