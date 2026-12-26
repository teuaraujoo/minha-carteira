"use client";

import { apiRequest } from "@/services/api-client";

export type OnboardingGoal =
  | "CONTROL_SPENDING"
  | "TRACK_FIXED_BILLS"
  | "SAVE_FOR_GOAL"
  | "SHARED_GROUPS";

export type OnboardingStepKey =
  | "ACCOUNT_REGISTERED"
  | "FIRST_FINANCIAL_ACCOUNT"
  | "FIRST_TRANSACTION"
  | "FIRST_BUDGET"
  | "FIRST_RECURRING"
  | "FIRST_GOAL"
  | "FIRST_SOCIAL_GROUP";

export interface OnboardingStepDto {
  key: OnboardingStepKey;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
  completed: boolean;
  highlighted: boolean;
}

export interface UserOnboardingDto {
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
  steps: OnboardingStepDto[];
}

export interface UpdateUserOnboardingPayload {
  primaryGoals?: OnboardingGoal[];
  markWelcomeCompleted?: boolean;
  markTourCompleted?: boolean;
  dismissChecklist?: boolean;
  restoreChecklist?: boolean;
  resetTour?: boolean;
}

export const onboardingService = {
  async getMyOnboarding(): Promise<UserOnboardingDto> {
    const { data } = await apiRequest<UserOnboardingDto>(
      "/api/v1/users/me/onboarding",
    );
    return data;
  },

  async updateMyOnboarding(
    payload: UpdateUserOnboardingPayload,
  ): Promise<UserOnboardingDto> {
    const { data } = await apiRequest<UserOnboardingDto>(
      "/api/v1/users/me/onboarding",
      {
        method: "PATCH",
        body: payload,
      },
    );
    return data;
  },
};
