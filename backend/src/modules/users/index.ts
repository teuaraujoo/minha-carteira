export type { AccountReactivationRecipient, AuthUser, AuthUserCredentials, PasswordResetRecipient, UserAuthEmailStatus } from "./domain/interfaces/users.interfaces.js";
export type { IUsersRepository } from "./domain/interfaces/users-repository.interface.js";
export type { RegisterUserInput, RegisterUserOutput } from "./application/dto/register-user.dto.js";
export { OnboardingGoal, OnboardingStepKey } from "./domain/enums/users.enums.js";
export type {
  IUserOnboardingRepository,
  OnboardingProgressCounts,
  UserOnboardingPatchData,
  UserOnboardingRecord,
} from "./domain/interfaces/user-onboarding-repository.interface.js";
export {
  buildPersonalizedOnboardingChecklist,
  type OnboardingStepItem,
  type PersonalizedOnboardingChecklist,
} from "./domain/services/onboarding-checklist.builder.js";
export type {
  UpdateUserOnboardingInput,
  UserOnboardingResponseDto,
} from "./application/dto/user-onboarding.dto.js";
export { UserOnboardingService } from "./application/services/user-onboarding.service.js";
export {
  PrismaUserOnboardingRepository,
  type PrismaUserOnboardingClient,
} from "./infrastructure/repositories/prisma-user-onboarding.repository.js";
export { PurgeInactiveAccountsService } from "./application/services/purge-inactive-accounts.service.js";
export { PrismaInactiveAccountPurgeRepository } from "./infrastructure/repositories/prisma-inactive-account-purge.repository.js";
export { InactiveAccountsPurgeScheduler } from "./infrastructure/schedulers/inactive-accounts-purge.scheduler.js";
