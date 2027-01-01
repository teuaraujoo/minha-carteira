import { randomUUID } from "node:crypto";
import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import type { CategoriesService } from "../../../categories/application/services/categories.service.js";
import { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import {
  NotificationCategory,
  NotificationType,
} from "../../../notifications/domain/enums/notification.enums.js";
import type { Goal } from "../../domain/entities/goal.entity.js";
import { GoalContributionMode, GoalStatus } from "../../domain/enums/goal.enums.js";
import type {
  GoalContributionWithAccount,
  IGoalContributionRepository,
} from "../../domain/interfaces/goal-contribution-repository.interface.js";
import type { IGoalRepository } from "../../domain/interfaces/goal-repository.interface.js";
import type {
  CreateGoalContributionResultDto,
  GoalContributionDto,
  GoalContributionsResponseDto,
  GoalDetailDto,
  GoalSummaryDto,
  ReverseGoalContributionResultDto,
} from "../dto/goal.dto.js";

function toGoalSummaryDto(goal: Goal): GoalSummaryDto {
  return {
    id: goal.id,
    userId: goal.userId,
    name: goal.name,
    description: goal.description,
    color: goal.color,
    icon: goal.icon,
    targetAmount: goal.targetAmount,
    currentAmount: goal.currentAmount,
    progressPercentage: goal.getProgressPercentage(),
    remainingAmount: goal.getRemainingAmount(),
    monthlyRequiredAmount: goal.getMonthlyRequiredAmount(),
    targetDate: goal.targetDate ? goal.targetDate.toISOString().slice(0, 10) : null,
    status: goal.status,
    completedAt: goal.completedAt ? goal.completedAt.toISOString() : null,
    convertedGroupId: goal.convertedGroupId,
    createdAt: goal.createdAt.toISOString(),
    updatedAt: goal.updatedAt.toISOString(),
  };
}

function toContributionDto(record: GoalContributionWithAccount): GoalContributionDto {
  const { contribution, account, destinationAccount, isReversed } = record;
  return {
    id: contribution.id,
    goalId: contribution.goalId,
    userId: contribution.userId,
    mode: contribution.mode,
    accountId: contribution.accountId,
    accountName: account?.name ?? null,
    destinationAccountId: contribution.destinationAccountId,
    destinationAccountName: destinationAccount?.name ?? null,
    kind: contribution.kind,
    transactionId: contribution.transactionId,
    isReversed: Boolean(isReversed),
    amount: contribution.amount,
    description: contribution.description,
    contributedAt: contribution.contributedAt.toISOString(),
    createdAt: contribution.createdAt.toISOString(),
  };
}

export class GoalsService {
  constructor(
    private readonly goalRepository: IGoalRepository,
    private readonly goalContributionRepository: IGoalContributionRepository,
    private readonly notificationsService?: NotificationsService,
    private readonly categoriesService?: CategoriesService,
  ) {}

  async createGoal(params: {
    userId: string;
    name: string;
    description?: string | null;
    color?: string | null;
    icon?: string | null;
    targetAmount?: number | null;
    targetDate?: Date | null;
  }): Promise<GoalSummaryDto> {
    const created = await this.goalRepository.create({
      id: randomUUID(),
      userId: params.userId,
      name: params.name.trim(),
      description: params.description !== undefined ? (params.description?.trim() || null) : null,
      color: params.color ?? null,
      icon: params.icon !== undefined ? (params.icon?.trim() || null) : null,
      targetAmount: params.targetAmount ?? null,
      targetDate: params.targetDate ?? null,
    });

    return toGoalSummaryDto(created);
  }

  async listGoals(params: {
    userId: string;
    status?: GoalStatus;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: GoalSummaryDto[]; meta: PaginationMeta }> {
    const result = await this.goalRepository.listByUser({
      userId: params.userId,
      ...(params.status !== undefined ? { status: params.status } : {}),
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map(toGoalSummaryDto),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async getGoalById(params: { goalId: string; userId: string }): Promise<GoalDetailDto> {
    const goal = await this.goalRepository.findByIdAndUser(params.goalId, params.userId);
    if (!goal) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Meta não encontrada.",
      });
    }

    return toGoalSummaryDto(goal);
  }

  async updateGoal(params: {
    goalId: string;
    userId: string;
    name?: string;
    description?: string | null;
    color?: string | null;
    icon?: string | null;
    targetAmount?: number | null;
    targetDate?: Date | null;
    status?: GoalStatus;
  }): Promise<GoalSummaryDto> {
    const existing = await this.goalRepository.findByIdAndUser(params.goalId, params.userId);
    if (!existing) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Meta não encontrada.",
      });
    }

    if (existing.status === GoalStatus.CONVERTED) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Metas convertidas em grupo não podem ser editadas.",
      });
    }

    const wasTargetReached =
      existing.targetAmount !== null && existing.currentAmount >= existing.targetAmount;
    const requestedStatus = params.status ?? existing.status;
    const effectiveTargetAmount =
      params.targetAmount !== undefined ? params.targetAmount : existing.targetAmount;

    if (
      wasTargetReached &&
      (requestedStatus === GoalStatus.ACTIVE || params.targetAmount !== undefined) &&
      (effectiveTargetAmount === null || effectiveTargetAmount <= existing.currentAmount)
    ) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Para reabrir ou ajustar uma meta já atingida, informe um valor-alvo maior que o valor acumulado.",
      });
    }

    if (wasTargetReached && requestedStatus === GoalStatus.PAUSED) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Não é possível pausar uma meta que já atingiu o valor-alvo. Reabra com um valor-alvo maior antes de pausar.",
      });
    }

    let finalStatus = requestedStatus;
    let completedAt: Date | null = null;

    if (effectiveTargetAmount !== null && effectiveTargetAmount <= existing.currentAmount) {
      finalStatus = GoalStatus.COMPLETED;
      completedAt = existing.completedAt ?? new Date();
    } else if (finalStatus === GoalStatus.COMPLETED) {
      completedAt = existing.completedAt ?? new Date();
    }

    const updated = await this.goalRepository.update({
      id: params.goalId,
      userId: params.userId,
      ...(params.name !== undefined ? { name: params.name.trim() } : {}),
      ...(params.description !== undefined
        ? { description: params.description?.trim() || null }
        : {}),
      ...(params.color !== undefined ? { color: params.color } : {}),
      ...(params.icon !== undefined ? { icon: params.icon?.trim() || null } : {}),
      ...(params.targetAmount !== undefined ? { targetAmount: params.targetAmount } : {}),
      ...(params.targetDate !== undefined ? { targetDate: params.targetDate } : {}),
      status: finalStatus,
      completedAt,
    });

    if (existing.status !== GoalStatus.COMPLETED && updated.status === GoalStatus.COMPLETED) {
      await this.notificationsService?.emit({
        userId: params.userId,
        category: NotificationCategory.GOALS_GROUPS,
        type: NotificationType.GOAL_COMPLETED,
        title: "Meta concluída!",
        message: `Parabéns! Sua meta "${updated.name}" foi concluída.`,
        actionUrl: `/goals/${updated.id}`,
        metadata: { goalId: updated.id },
      });
    }

    return toGoalSummaryDto(updated);
  }

  async deleteGoal(params: { goalId: string; userId: string }): Promise<void> {
    const deleted = await this.goalRepository.deleteByIdAndUser(params.goalId, params.userId);
    if (!deleted) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Meta não encontrada.",
      });
    }
  }

  async contribute(params: {
    goalId: string;
    userId: string;
    mode?: GoalContributionMode;
    accountId?: string | null;
    destinationAccountId?: string | null;
    categoryId?: string | null;
    amount: number;
    description?: string | null;
    contributedAt?: Date;
  }): Promise<CreateGoalContributionResultDto> {
    const goal = await this.goalRepository.findByIdAndUser(params.goalId, params.userId);
    if (!goal) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Meta não encontrada.",
      });
    }

    if (goal.status !== GoalStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Só é possível registrar contribuições em metas ativas.",
      });
    }

    const mode = params.mode ?? GoalContributionMode.EXPENSE;
    const cleanDescription = params.description?.trim() || null;
    const contributedAt = params.contributedAt ?? new Date();
    const transactionDescription =
      mode === GoalContributionMode.TRANSFER
        ? `Transferência para meta: ${goal.name}`.slice(0, 120)
        : `Contribuição para meta: ${goal.name}`.slice(0, 120);

    let resolvedCategoryId: string | null = params.categoryId ?? null;
    if (
      mode === GoalContributionMode.TRANSFER &&
      params.categoryId === undefined &&
      this.categoriesService &&
      typeof this.categoriesService.findDefaultActiveCategoryByName === "function"
    ) {
      const defaultTransferCategory = await this.categoriesService.findDefaultActiveCategoryByName(
        "Transferências",
      );
      resolvedCategoryId = defaultTransferCategory?.id ?? null;
    } else if (
      mode !== GoalContributionMode.RECORD_ONLY &&
      params.categoryId !== undefined &&
      params.categoryId !== null &&
      this.categoriesService
    ) {
      const category = await this.categoriesService.getCategoryById({
        userId: params.userId,
        categoryId: params.categoryId,
      });
      if (category.status !== CategoryStatus.ACTIVE) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "A categoria selecionada está inativa e não pode ser vinculada.",
        });
      }
    }

    const result = await this.goalContributionRepository.recordContributionWithTransaction({
      contributionId: randomUUID(),
      transactionId: mode === GoalContributionMode.RECORD_ONLY ? null : randomUUID(),
      goalId: params.goalId,
      userId: params.userId,
      mode,
      accountId: params.accountId ?? null,
      destinationAccountId:
        mode === GoalContributionMode.TRANSFER ? (params.destinationAccountId ?? null) : null,
      categoryId: mode === GoalContributionMode.RECORD_ONLY ? null : resolvedCategoryId,
      amount: params.amount,
      description: cleanDescription,
      transactionDescription,
      contributedAt,
    });

    if (result.updatedGoal.status === GoalStatus.COMPLETED) {
      await this.notificationsService?.emit({
        userId: params.userId,
        category: NotificationCategory.GOALS_GROUPS,
        type: NotificationType.GOAL_COMPLETED,
        title: "Meta concluída!",
        message: `Parabéns! Você atingiu o objetivo da meta "${result.updatedGoal.name}".`,
        actionUrl: `/goals/${result.updatedGoal.id}`,
        metadata: { goalId: result.updatedGoal.id },
      });
    }

    return {
      contribution: toContributionDto(result.contribution),
      goal: toGoalSummaryDto(result.updatedGoal),
    };
  }

  async reverseContribution(params: {
    goalId: string;
    contributionId: string;
    userId: string;
  }): Promise<ReverseGoalContributionResultDto> {
    if (!this.goalContributionRepository.reverseContribution) {
      throw new AppError({
        status: 500,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Estorno direto de contribuição não suportado pelo repositório.",
      });
    }

    const result = await this.goalContributionRepository.reverseContribution({
      reversalId: randomUUID(),
      goalId: params.goalId,
      contributionId: params.contributionId,
      userId: params.userId,
      reversedAt: new Date(),
    });

    return {
      reversal: toContributionDto(result.reversal),
      goal: toGoalSummaryDto(result.updatedGoal),
    };
  }

  async listContributions(params: {
    goalId: string;
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ data: GoalContributionsResponseDto; meta: PaginationMeta }> {
    const goal = await this.goalRepository.findByIdAndUser(params.goalId, params.userId);
    if (!goal) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Meta não encontrada.",
      });
    }

    const [listResult, series] = await Promise.all([
      this.goalContributionRepository.listByGoal({
        goalId: params.goalId,
        userId: params.userId,
        offset: params.offset,
        limit: params.pageSize,
      }),
      this.goalContributionRepository.getSeriesByGoal(params.goalId, params.userId),
    ]);

    return {
      data: {
        items: listResult.items.map(toContributionDto),
        series,
      },
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        listResult.total,
      ),
    };
  }
}
