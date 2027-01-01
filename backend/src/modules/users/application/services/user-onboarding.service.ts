import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type {
  IUserOnboardingRepository,
  UserOnboardingPatchData,
} from "../../domain/interfaces/user-onboarding-repository.interface.js";
import { buildPersonalizedOnboardingChecklist } from "../../domain/services/onboarding-checklist.builder.js";
import type {
  UpdateUserOnboardingInput,
  UserOnboardingResponseDto,
} from "../dto/user-onboarding.dto.js";

export class UserOnboardingService {
  constructor(
    private readonly repository: IUserOnboardingRepository,
    private readonly logger: AppLogger,
  ) {}

  async getMyOnboarding(
    userId: string,
    now: Date = new Date(),
  ): Promise<UserOnboardingResponseDto> {
    const [existingRecord, counts] = await Promise.all([
      this.repository.findByUserId(userId),
      this.repository.getUserProgressCounts(userId),
    ]);

    let record = existingRecord;
    const isVeteranUser =
      record === null && (counts.accountsCount > 0 || counts.transactionsCount > 0);
    const checklist = buildPersonalizedOnboardingChecklist(
      record?.primaryGoals ?? [],
      counts,
    );

    if (
      !isVeteranUser &&
      record !== null &&
      checklist.completedCount === checklist.totalCount &&
      record.completedAt === null
    ) {
      try {
        record = await this.repository.upsertPatch(userId, { completedAt: now }, now);
      } catch (error) {
        this.logger.warn({
          event: "users.onboarding.updated",
          module: "users",
          message: "Falha best-effort ao registrar conclusão automática do onboarding.",
          context: { operation: "getMyOnboarding", userId },
          error,
        });
      }
    }

    const shouldShowWelcome = !isVeteranUser && (record?.welcomeCompletedAt ?? null) === null;
    const shouldShowChecklist =
      !isVeteranUser && (record?.checklistDismissedAt ?? null) === null;

    return {
      primaryGoals: record?.primaryGoals ?? [],
      welcomeCompletedAt: record?.welcomeCompletedAt
        ? record.welcomeCompletedAt.toISOString()
        : null,
      tourCompletedAt: record?.tourCompletedAt ? record.tourCompletedAt.toISOString() : null,
      checklistDismissedAt: record?.checklistDismissedAt
        ? record.checklistDismissedAt.toISOString()
        : null,
      completedAt: record?.completedAt ? record.completedAt.toISOString() : null,
      isVeteranUser,
      shouldShowWelcome,
      shouldShowChecklist,
      completedCount: checklist.completedCount,
      totalCount: checklist.totalCount,
      progressPercent: checklist.progressPercent,
      steps: checklist.steps,
    };
  }

  async updateMyOnboarding(
    userId: string,
    input: UpdateUserOnboardingInput,
    now: Date = new Date(),
  ): Promise<UserOnboardingResponseDto> {
    const patch: UserOnboardingPatchData = {};

    if (input.primaryGoals !== undefined) {
      patch.primaryGoals = input.primaryGoals;
    }
    if (input.markWelcomeCompleted) {
      patch.welcomeCompletedAt = now;
    }
    if (input.resetTour) {
      patch.tourCompletedAt = null;
    } else if (input.markTourCompleted) {
      patch.tourCompletedAt = now;
    }
    if (input.restoreChecklist) {
      patch.checklistDismissedAt = null;
    } else if (input.dismissChecklist) {
      patch.checklistDismissedAt = now;
    }

    // Garante que usuários antigos sem registro prévio não reabram o modal de 1º acesso
    // ao refazer o tour ou restaurar o checklist nas Configurações.
    if (
      (input.restoreChecklist || input.resetTour || input.markTourCompleted) &&
      patch.welcomeCompletedAt === undefined
    ) {
      const existing = await this.repository.findByUserId(userId);
      if (existing === null) {
        const counts = await this.repository.getUserProgressCounts(userId);
        if (counts.accountsCount > 0 || counts.transactionsCount > 0) {
          patch.welcomeCompletedAt = now;
          if (!input.restoreChecklist && patch.checklistDismissedAt === undefined) {
            patch.checklistDismissedAt = now;
          }
        }
      }
    }

    await this.repository.upsertPatch(userId, patch, now);

    this.logger.info({
      event: "users.onboarding.updated",
      module: "users",
      message: "Estado de onboarding do usuário atualizado.",
      context: { operation: "updateMyOnboarding", userId },
    });

    return this.getMyOnboarding(userId, now);
  }
}
