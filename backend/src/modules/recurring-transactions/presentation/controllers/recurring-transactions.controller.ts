import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import { sendCreated, sendNoContent, sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { RecurringTransactionsService } from "../../application/services/recurring-transactions.service.js";
import {
  createRecurringTransactionSchema,
  listRecurringTransactionsQuerySchema,
  recurringIdParamSchema,
  updateRecurringTransactionSchema,
} from "../schemas/recurring-transactions.schemas.js";

export class RecurringTransactionsController {
  constructor(private readonly recurringTransactionsService: RecurringTransactionsService) {}

  create = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const parsedBody = createRecurringTransactionSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw validationError("Dados de criação da recorrência inválidos.", parsedBody.error);
    }

    const created = await this.recurringTransactionsService.createRecurringTransaction({
      userId,
      accountId: parsedBody.data.accountId,
      ...(parsedBody.data.destinationAccountId !== undefined
        ? { destinationAccountId: parsedBody.data.destinationAccountId }
        : {}),
      name: parsedBody.data.name,
      amount: parsedBody.data.amount,
      type: parsedBody.data.type,
      frequency: parsedBody.data.frequency,
      startDate: parsedBody.data.startDate,
      ...(parsedBody.data.categoryId !== undefined ? { categoryId: parsedBody.data.categoryId } : {}),
      ...(parsedBody.data.description !== undefined ? { description: parsedBody.data.description } : {}),
      ...(parsedBody.data.interval !== undefined ? { interval: parsedBody.data.interval } : {}),
      ...(parsedBody.data.endDate !== undefined ? { endDate: parsedBody.data.endDate } : {}),
    });

    sendCreated(response, created);
  };

  list = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const pagination = parsePagination({
      page: request.query.page,
      pageSize: request.query.pageSize,
    });

    const parsedQuery = listRecurringTransactionsQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      throw validationError("Parâmetros de filtro ou ordenação das recorrências inválidos.", parsedQuery.error);
    }

    const result = await this.recurringTransactionsService.listRecurringTransactions({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
      ...(parsedQuery.data.status !== undefined ? { status: parsedQuery.data.status } : {}),
      ...(parsedQuery.data.type !== undefined ? { type: parsedQuery.data.type } : {}),
      ...(parsedQuery.data.accountId !== undefined ? { accountId: parsedQuery.data.accountId } : {}),
      ...(parsedQuery.data.categoryId !== undefined ? { categoryId: parsedQuery.data.categoryId } : {}),
      ...(parsedQuery.data.frequency !== undefined ? { frequency: parsedQuery.data.frequency } : {}),
      ...(parsedQuery.data.search !== undefined && parsedQuery.data.search.length > 0
        ? { search: parsedQuery.data.search }
        : {}),
      ...(parsedQuery.data.sortBy !== undefined ? { sortBy: parsedQuery.data.sortBy } : {}),
      ...(parsedQuery.data.sortOrder !== undefined ? { sortOrder: parsedQuery.data.sortOrder } : {}),
    });

    sendSuccess(response, result.items, result.meta);
  };

  getById = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const recurringId = parseRecurringIdParam(request);
    const recurring = await this.recurringTransactionsService.getRecurringTransactionById({
      userId,
      recurringId,
    });
    sendSuccess(response, recurring);
  };

  update = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const recurringId = parseRecurringIdParam(request);
    const parsedBody = updateRecurringTransactionSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw validationError("Dados de atualização da recorrência inválidos.", parsedBody.error);
    }

    const updated = await this.recurringTransactionsService.updateRecurringTransaction({
      userId,
      recurringId,
      ...(parsedBody.data.accountId !== undefined ? { accountId: parsedBody.data.accountId } : {}),
      ...(parsedBody.data.destinationAccountId !== undefined
        ? { destinationAccountId: parsedBody.data.destinationAccountId }
        : {}),
      ...(parsedBody.data.categoryId !== undefined ? { categoryId: parsedBody.data.categoryId } : {}),
      ...(parsedBody.data.name !== undefined ? { name: parsedBody.data.name } : {}),
      ...(parsedBody.data.description !== undefined ? { description: parsedBody.data.description } : {}),
      ...(parsedBody.data.amount !== undefined ? { amount: parsedBody.data.amount } : {}),
      ...(parsedBody.data.type !== undefined ? { type: parsedBody.data.type } : {}),
      ...(parsedBody.data.frequency !== undefined ? { frequency: parsedBody.data.frequency } : {}),
      ...(parsedBody.data.interval !== undefined ? { interval: parsedBody.data.interval } : {}),
      ...(parsedBody.data.startDate !== undefined ? { startDate: parsedBody.data.startDate } : {}),
      ...(parsedBody.data.endDate !== undefined ? { endDate: parsedBody.data.endDate } : {}),
      ...(parsedBody.data.nextRunDate !== undefined ? { nextRunDate: parsedBody.data.nextRunDate } : {}),
    });

    sendSuccess(response, updated);
  };

  deactivate = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const recurringId = parseRecurringIdParam(request);
    const updated = await this.recurringTransactionsService.deactivateRecurringTransaction({
      userId,
      recurringId,
    });
    sendSuccess(response, updated);
  };

  reactivate = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const recurringId = parseRecurringIdParam(request);
    const updated = await this.recurringTransactionsService.reactivateRecurringTransaction({
      userId,
      recurringId,
    });
    sendSuccess(response, updated);
  };

  processNow = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const recurringId = parseRecurringIdParam(request);
    const result = await this.recurringTransactionsService.processNow({
      userId,
      recurringId,
    });
    sendCreated(response, result);
  };

  delete = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const recurringId = parseRecurringIdParam(request);
    await this.recurringTransactionsService.deleteRecurringTransaction({
      userId,
      recurringId,
    });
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

function parseRecurringIdParam(request: Request): string {
  const parsed = recurringIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    throw validationError("ID da recorrência inválido.", parsed.error);
  }
  return parsed.data.recurringId;
}

function validationError(message: string, cause: unknown): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    cause,
  });
}
