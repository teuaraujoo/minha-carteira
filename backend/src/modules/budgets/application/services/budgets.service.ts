import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { CategoriesService } from "../../../categories/application/services/categories.service.js";
import {
  Budget,
  getPreviousCompetence,
  validateBudgetMonth,
  validateBudgetYear,
} from "../../domain/entities/budget.entity.js";
import {
  BudgetAlertStatusFilter,
  BudgetSortBy,
  SortOrder,
} from "../../domain/enums/budget.enums.js";
import type { IBudgetRepository } from "../../domain/interfaces/budget-repository.interface.js";
import type { BudgetListQuery } from "../../domain/interfaces/budget.interfaces.js";
import type {
  BudgetResponseDto,
  CopyPreviousMonthBudgetsDto,
  CopyPreviousMonthBudgetsResponseDto,
  CreateBudgetDto,
  DeleteBudgetInputDto,
  GetBudgetByIdInputDto,
  ListBudgetsQueryDto,
  PaginatedBudgetsResponseDto,
  UpdateBudgetDto,
} from "../dto/budget.dto.js";
import { BudgetMapper } from "../mappers/budget.mapper.js";
import type { AutoRenewBudgetsService } from "./auto-renew-budgets.service.js";

export class BudgetsService {
  constructor(
    private readonly budgetRepository: IBudgetRepository,
    private readonly categoriesService: CategoriesService,
    private readonly logger: AppLogger,
    private readonly autoRenewBudgetsService?: Pick<
      AutoRenewBudgetsService,
      "renewForUserIfCurrentCompetence"
    >,
  ) {}

  /** Cria um orçamento mensal para uma categoria ativa e acessível, garantindo unicidade na competência. */
  async createBudget(input: CreateBudgetDto): Promise<BudgetResponseDto> {
    const budget = createDomainBudget(input);

    await this.assertActiveAccessibleCategory(input.userId, budget.categoryId);

    const existing = await this.budgetRepository.findByUserCategoryAndCompetence(
      input.userId,
      budget.categoryId,
      budget.year,
      budget.month,
    );
    if (existing) {
      throw duplicateBudgetError();
    }

    const created = await this.budgetRepository.create(budget);
    this.logger.info({
      event: "budgets.created",
      module: "budgets",
      message: "Orçamento mensal cadastrado.",
      context: {
        userId: input.userId,
        budgetId: created.budget.id,
        categoryId: created.budget.categoryId,
        operation: "createBudget",
      },
    });

    return BudgetMapper.toDto(created);
  }

  /** Lista orçamentos da competência com consumo calculado, filtros, ordenação, paginação global e resumo. */
  async listBudgets(input: ListBudgetsQueryDto): Promise<PaginatedBudgetsResponseDto> {
    const now = new Date();
    const { year, month } = resolveCompetence(
      input.year ?? now.getUTCFullYear(),
      input.month ?? now.getUTCMonth() + 1,
    );

    const trimmedSearch = input.search?.trim();
    const normalizedAlertStatus =
      input.alertStatus === undefined || input.alertStatus === BudgetAlertStatusFilter.ALL
        ? undefined
        : input.alertStatus;

    const sortBy = input.sortBy ?? BudgetSortBy.USAGE_PERCENTAGE;
    const defaultSortOrder =
      sortBy === BudgetSortBy.CATEGORY_NAME ? SortOrder.ASC : SortOrder.DESC;

    const query: BudgetListQuery = {
      userId: input.userId,
      year,
      month,
      page: input.page,
      pageSize: input.pageSize,
      offset: input.offset,
      sortBy,
      sortOrder: input.sortOrder ?? defaultSortOrder,
      ...(normalizedAlertStatus !== undefined ? { alertStatus: normalizedAlertStatus } : {}),
      ...(trimmedSearch ? { search: trimmedSearch } : {}),
    };

    if (this.autoRenewBudgetsService) {
      try {
        await this.autoRenewBudgetsService.renewForUserIfCurrentCompetence(
          input.userId,
          year,
          month,
          now,
        );
      } catch (error) {
        this.logger.error({
          event: "budgets.auto_renewal.fallback_failed",
          module: "budgets",
          message: "Falha ao executar renovação automática sob demanda na listagem de orçamentos.",
          context: {
            userId: input.userId,
            operation: "listBudgets",
          },
          error,
        });
      }
    }

    const result = await this.budgetRepository.findManyByUserId(query);
    const pagination = createPaginationMeta(
      { page: input.page, pageSize: input.pageSize, offset: input.offset },
      result.total,
    );

    return {
      items: result.items.map(BudgetMapper.toDto),
      meta: {
        ...pagination,
        ...result.summary,
      },
    };
  }

  /** Detalha um orçamento pertencente ao usuário autenticado com métricas calculadas. */
  async getBudgetById(input: GetBudgetByIdInputDto): Promise<BudgetResponseDto> {
    const found = await this.findOwnedOrThrow(input.budgetId, input.userId);
    return BudgetMapper.toDto(found);
  }

  /** Copia os orçamentos ativos do mês anterior para a competência destino sem sobrescrever os existentes. */
  async copyPreviousMonthBudgets(
    input: CopyPreviousMonthBudgetsDto,
  ): Promise<CopyPreviousMonthBudgetsResponseDto> {
    const target = resolveCompetence(input.year, input.month);
    let source: { year: number; month: number };
    try {
      source = getPreviousCompetence(target.year, target.month);
    } catch (error) {
      throw mapBudgetDomainError(error);
    }

    const [sourceBudgets, targetBudgets] = await Promise.all([
      this.budgetRepository.findAllByUserAndCompetence(input.userId, source.year, source.month),
      this.budgetRepository.findAllByUserAndCompetence(input.userId, target.year, target.month),
    ]);

    const existingCategoryIds = new Set(targetBudgets.map((item) => item.budget.categoryId));
    const budgetsToCreate: Budget[] = [];
    let skippedCount = 0;
    const now = new Date();

    for (const item of sourceBudgets) {
      if (
        item.category.status !== CategoryStatus.ACTIVE ||
        existingCategoryIds.has(item.budget.categoryId)
      ) {
        skippedCount += 1;
        continue;
      }

      budgetsToCreate.push(
        Budget.create({
          userId: input.userId,
          categoryId: item.budget.categoryId,
          year: target.year,
          month: target.month,
          limitAmount: item.budget.limitAmount,
          notes: item.budget.notes,
          autoRenew: item.budget.autoRenew,
          now,
        }),
      );
    }

    const created =
      budgetsToCreate.length > 0
        ? await this.budgetRepository.createMany(budgetsToCreate)
        : [];
    // Contabiliza também eventuais duplicatas ignoradas por skipDuplicates sob requisições concorrentes.
    const concurrencySkipped = Math.max(0, budgetsToCreate.length - created.length);
    const totalSkippedCount = skippedCount + concurrencySkipped;

    this.logger.info({
      event: "budgets.copied",
      module: "budgets",
      message: "Cópia de orçamentos do mês anterior concluída.",
      context: {
        userId: input.userId,
        count: created.length,
        operation: "copyPreviousMonthBudgets",
      },
    });

    return {
      sourceYear: source.year,
      sourceMonth: source.month,
      targetYear: target.year,
      targetMonth: target.month,
      copiedCount: created.length,
      skippedCount: totalSkippedCount,
      items: created.map(BudgetMapper.toDto),
    };
  }

  /** Atualiza limite mensal, observações e/ou repetição automática de um orçamento existente. */
  async updateBudget(input: UpdateBudgetDto): Promise<BudgetResponseDto> {
    if (
      input.limitAmount === undefined &&
      input.notes === undefined &&
      input.autoRenew === undefined
    ) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Informe ao menos um campo para atualizar o orçamento.",
      });
    }

    const existing = await this.findOwnedOrThrow(input.budgetId, input.userId);
    const budget = existing.budget;

    try {
      budget.updateDetails({
        ...(input.limitAmount !== undefined ? { limitAmount: input.limitAmount } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.autoRenew !== undefined ? { autoRenew: input.autoRenew } : {}),
      });
    } catch (error) {
      throw mapBudgetDomainError(error);
    }

    const updated = await this.budgetRepository.update(budget);
    this.logger.info({
      event: "budgets.updated",
      module: "budgets",
      message: "Orçamento mensal atualizado.",
      context: {
        userId: input.userId,
        budgetId: updated.budget.id,
        categoryId: updated.budget.categoryId,
        operation: "updateBudget",
      },
    });

    return BudgetMapper.toDto(updated);
  }

  /** Exclui fisicamente um orçamento pertencente ao usuário autenticado. */
  async deleteBudget(input: DeleteBudgetInputDto): Promise<void> {
    const existing = await this.findOwnedOrThrow(input.budgetId, input.userId);
    const deleted = await this.budgetRepository.deleteByIdAndUserId(
      existing.budget.id,
      input.userId,
    );
    if (!deleted) {
      throw budgetNotFoundError();
    }

    this.logger.info({
      event: "budgets.deleted",
      module: "budgets",
      message: "Orçamento mensal excluído.",
      context: {
        userId: input.userId,
        budgetId: existing.budget.id,
        categoryId: existing.budget.categoryId,
        operation: "deleteBudget",
      },
    });
  }

  private async findOwnedOrThrow(budgetId: string, userId: string) {
    const found = await this.budgetRepository.findByIdAndUserId(budgetId, userId);
    if (!found) {
      throw budgetNotFoundError();
    }
    return found;
  }

  private async assertActiveAccessibleCategory(
    userId: string,
    categoryId: string,
  ): Promise<void> {
    const category = await this.categoriesService.getCategoryById({ userId, categoryId });
    if (category.status !== CategoryStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "A categoria selecionada está inativa e não pode receber novos orçamentos.",
      });
    }
  }
}

function createDomainBudget(input: CreateBudgetDto): Budget {
  try {
    return Budget.create({
      userId: input.userId,
      categoryId: input.categoryId,
      year: input.year,
      month: input.month,
      limitAmount: input.limitAmount,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      autoRenew: input.autoRenew ?? false,
    });
  } catch (error) {
    throw mapBudgetDomainError(error);
  }
}

function resolveCompetence(year: number, month: number): { year: number; month: number } {
  try {
    return {
      year: validateBudgetYear(year),
      month: validateBudgetMonth(month),
    };
  } catch (error) {
    throw mapBudgetDomainError(error);
  }
}

function mapBudgetDomainError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof TypeError || error instanceof RangeError) {
    return new AppError({
      status: 400,
      code: ErrorCode.VALIDATION_ERROR,
      message: error.message,
      cause: error,
    });
  }
  throw error;
}

function budgetNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: ErrorCode.NOT_FOUND,
    message: "Orçamento não encontrado.",
  });
}

function duplicateBudgetError(): AppError {
  return new AppError({
    status: 409,
    code: ErrorCode.CONFLICT,
    message: "Já existe um orçamento cadastrado para esta categoria neste mês.",
  });
}
