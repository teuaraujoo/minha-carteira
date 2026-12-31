import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import {
  sendCreated,
  sendNoContent,
  sendSuccess,
} from "../../../../shared/presentation/http/success-response.js";
import type { GoalsService } from "../../application/services/goals.service.js";
import {
  contributionIdParamSchema,
  createGoalContributionSchema,
  createGoalSchema,
  goalIdParamSchema,
  listGoalsQuerySchema,
  updateGoalSchema,
} from "../schemas/goal.schemas.js";

type AuthenticatedRequest = Request & {
  auth?: { userId: string; sessionId: string };
};

export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  async create(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const parsed = createGoalSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para criação da meta inválidos.", parsed.error);
    }

    const goal = await this.goalsService.createGoal({
      userId,
      name: parsed.data.name,
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.color !== undefined ? { color: parsed.data.color } : {}),
      ...(parsed.data.icon !== undefined ? { icon: parsed.data.icon } : {}),
      ...(parsed.data.targetAmount !== undefined ? { targetAmount: parsed.data.targetAmount } : {}),
      ...(parsed.data.targetDate !== undefined ? { targetDate: parsed.data.targetDate } : {}),
    });

    sendCreated(response, goal);
  }

  async list(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const { page, pageSize, ...filterQuery } = request.query;
    const pagination = parsePagination({ page, pageSize });
    const parsedFilter = listGoalsQuerySchema.safeParse(filterQuery);
    if (!parsedFilter.success) {
      throw validationError("Parâmetros de listagem de metas inválidos.", parsedFilter.error);
    }

    const result = await this.goalsService.listGoals({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
      ...(parsedFilter.data.status !== undefined ? { status: parsedFilter.data.status } : {}),
    });

    sendSuccess(response, result.items, result.meta);
  }

  async getById(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const goalId = parseGoalIdParam(request);
    const goal = await this.goalsService.getGoalById({ goalId, userId });
    sendSuccess(response, goal);
  }

  async update(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const goalId = parseGoalIdParam(request);
    const parsed = updateGoalSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para atualização da meta inválidos.", parsed.error);
    }

    const goal = await this.goalsService.updateGoal({
      goalId,
      userId,
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.color !== undefined ? { color: parsed.data.color } : {}),
      ...(parsed.data.icon !== undefined ? { icon: parsed.data.icon } : {}),
      ...(parsed.data.targetAmount !== undefined ? { targetAmount: parsed.data.targetAmount } : {}),
      ...(parsed.data.targetDate !== undefined ? { targetDate: parsed.data.targetDate } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    });

    sendSuccess(response, goal);
  }

  async delete(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const goalId = parseGoalIdParam(request);
    await this.goalsService.deleteGoal({ goalId, userId });
    sendNoContent(response);
  }

  async contribute(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const goalId = parseGoalIdParam(request);
    const parsed = createGoalContributionSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados da contribuição inválidos.", parsed.error);
    }

    const result = await this.goalsService.contribute({
      goalId,
      userId,
      mode: parsed.data.mode,
      accountId: parsed.data.accountId ?? null,
      destinationAccountId: parsed.data.destinationAccountId ?? null,
      ...(parsed.data.categoryId !== undefined ? { categoryId: parsed.data.categoryId } : {}),
      amount: parsed.data.amount,
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.contributedAt !== undefined
        ? { contributedAt: parsed.data.contributedAt }
        : {}),
    });

    sendCreated(response, result);
  }

  async reverseContribution(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const parsed = contributionIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetros do estorno de contribuição inválidos.", parsed.error);
    }

    const result = await this.goalsService.reverseContribution({
      goalId: parsed.data.goalId,
      contributionId: parsed.data.contributionId,
      userId,
    });

    sendSuccess(response, result);
  }

  async listContributions(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const goalId = parseGoalIdParam(request);
    const pagination = parsePagination({
      page: request.query.page,
      pageSize: request.query.pageSize,
    });

    const result = await this.goalsService.listContributions({
      goalId,
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.data, result.meta);
  }
}

function requireUserId(request: Request): string {
  const userId = (request as AuthenticatedRequest).auth?.userId;
  if (!userId) {
    throw new AppError({
      status: 401,
      code: ErrorCode.UNAUTHORIZED,
      message: "Usuário não autenticado.",
    });
  }
  return userId;
}

function parseGoalIdParam(request: Request): string {
  const parsed = goalIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    throw validationError("Identificador da meta inválido.", parsed.error);
  }
  return parsed.data.goalId;
}

function validationError(
  message: string,
  error: { issues: Array<{ path: PropertyKey[]; message: string }> },
): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    details: error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    })),
  });
}
