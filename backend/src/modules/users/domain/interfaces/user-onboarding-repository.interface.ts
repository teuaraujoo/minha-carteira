import type { OnboardingGoal } from "../enums/users.enums.js";

export interface UserOnboardingRecord {
  userId: string;
  primaryGoals: OnboardingGoal[];
  welcomeCompletedAt: Date | null;
  tourCompletedAt: Date | null;
  checklistDismissedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OnboardingProgressCounts {
  accountsCount: number;
  transactionsCount: number;
  recurringCount: number;
  budgetsCount: number;
  goalsCount: number;
  groupsOrFriendsCount: number;
}

export interface UserOnboardingPatchData {
  primaryGoals?: OnboardingGoal[] | undefined;
  welcomeCompletedAt?: Date | null | undefined;
  tourCompletedAt?: Date | null | undefined;
  checklistDismissedAt?: Date | null | undefined;
  completedAt?: Date | null | undefined;
}

export interface IUserOnboardingRepository {
  findByUserId(userId: string): Promise<UserOnboardingRecord | null>;
  upsertPatch(userId: string, patch: UserOnboardingPatchData, now?: Date): Promise<UserOnboardingRecord>;
  getUserProgressCounts(userId: string): Promise<OnboardingProgressCounts>;
}
