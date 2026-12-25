import type { OnboardingGoal } from "../../domain/enums/users.enums.js";
import type { OnboardingStepItem } from "../../domain/services/onboarding-checklist.builder.js";

export interface UpdateUserOnboardingInput {
  primaryGoals?: OnboardingGoal[] | undefined;
  markWelcomeCompleted?: boolean | undefined;
  markTourCompleted?: boolean | undefined;
  dismissChecklist?: boolean | undefined;
  restoreChecklist?: boolean | undefined;
  resetTour?: boolean | undefined;
}

export interface UserOnboardingResponseDto {
  primaryGoals: OnboardingGoal[];
  welcomeCompletedAt: string | null;
  tourCompletedAt: string | null;
  checklistDismissedAt: string | null;
  completedAt: string | null;
  isVeteranUser: boolean;
  shouldShowWelcome: boolean;
  shouldShowChecklist: boolean;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  steps: OnboardingStepItem[];
}
