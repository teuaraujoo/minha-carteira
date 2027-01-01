import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { getCurrentSaoPauloCompetence } from "../../domain/entities/budget.entity.js";
import type { IBudgetRepository } from "../../domain/interfaces/budget-repository.interface.js";
import type {
  AutoRenewBudgetsResult,
  BatchAutoRenewBudgetsResult,
} from "../../domain/interfaces/budget.interfaces.js";

const USER_BATCH_SIZE = 100;

/** Orquestra a renovação automática de orçamentos no acesso à competência corrente e em lote diário. */
export class AutoRenewBudgetsService {
  constructor(
    private readonly budgetRepository: IBudgetRepository,
    private readonly logger: AppLogger,
  ) {}

  /** Materializa orçamentos recorrentes apenas quando a competência acessada é a atual em America/Sao_Paulo. */
  async renewForUserIfCurrentCompetence(
    userId: string,
    year: number,
    month: number,
    now: Date = new Date(),
  ): Promise<AutoRenewBudgetsResult> {
    const current = getCurrentSaoPauloCompetence(now);
    if (current.year !== year || current.month !== month) {
      return { createdCount: 0, markedSourceCount: 0 };
    }

    const result = await this.budgetRepository.autoRenewEligibleBudgetsForUser(
      userId,
      year,
      month,
      now,
    );

    if (result.createdCount > 0) {
      this.logger.info({
        event: "budgets.auto_renewed",
        module: "budgets",
        message: "Orçamentos recorrentes renovados automaticamente sob demanda.",
        context: {
          userId,
          count: result.createdCount,
          operation: "renewForUserIfCurrentCompetence",
        },
      });
    }

    return result;
  }

  /** Processa em lotes usuários ativos que possuem orçamentos elegíveis para a competência atual. */
  async renewAllActiveUsers(now: Date = new Date()): Promise<BatchAutoRenewBudgetsResult> {
    const current = getCurrentSaoPauloCompetence(now);
    let afterUserId: string | undefined;
    let processedUsers = 0;
    let createdCount = 0;
    let markedSourceCount = 0;
    let failedUsers = 0;

    while (true) {
      const userIds = await this.budgetRepository.findActiveUserIdsWithPendingAutoRenewal(
        current.year,
        current.month,
        USER_BATCH_SIZE,
        afterUserId,
      );
      if (userIds.length === 0) break;

      for (const userId of userIds) {
        processedUsers += 1;
        try {
          const result = await this.budgetRepository.autoRenewEligibleBudgetsForUser(
            userId,
            current.year,
            current.month,
            now,
          );
          createdCount += result.createdCount;
          markedSourceCount += result.markedSourceCount;
        } catch (error) {
          failedUsers += 1;
          this.logger.error({
            event: "budgets.auto_renewal.user_failed",
            module: "budgets",
            message: "Falha ao renovar automaticamente orçamentos de um usuário ativo.",
            context: {
              userId,
              operation: "renewAllActiveUsers",
            },
            error,
          });
        }
      }

      if (userIds.length < USER_BATCH_SIZE) break;
      afterUserId = userIds[userIds.length - 1];
    }

    if (processedUsers > 0 || failedUsers > 0) {
      this.logger.info({
        event: "budgets.auto_renewal.batch_completed",
        module: "budgets",
        message: "Processamento diário de renovação automática de orçamentos concluído.",
        context: {
          count: createdCount,
          operation: "renewAllActiveUsers",
        },
      });
    }

    return {
      targetCompetence: current.competence,
      processedUsers,
      createdCount,
      markedSourceCount,
      failedUsers,
    };
  }
}
