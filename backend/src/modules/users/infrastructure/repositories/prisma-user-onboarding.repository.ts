import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import {
  AccountStatus as PrismaAccountStatus,
  FriendshipStatus as PrismaFriendshipStatus,
  GroupMemberStatus as PrismaGroupMemberStatus,
  OnboardingGoal as PrismaOnboardingGoal,
} from "../../../../../generated/prisma/enums.js";
import type { OnboardingGoal } from "../../domain/enums/users.enums.js";
import type {
  IUserOnboardingRepository,
  OnboardingProgressCounts,
  UserOnboardingPatchData,
  UserOnboardingRecord,
} from "../../domain/interfaces/user-onboarding-repository.interface.js";

export interface PrismaUserOnboardingClient {
  userOnboarding: Pick<PrismaClient["userOnboarding"], "findUnique" | "upsert">;
  account: Pick<PrismaClient["account"], "findFirst">;
  transaction: Pick<PrismaClient["transaction"], "findFirst">;
  recurringTransaction: Pick<PrismaClient["recurringTransaction"], "findFirst">;
  budget: Pick<PrismaClient["budget"], "findFirst">;
  goal: Pick<PrismaClient["goal"], "findFirst">;
  groupMember: Pick<PrismaClient["groupMember"], "findFirst">;
  friendship: Pick<PrismaClient["friendship"], "findFirst">;
}

export class PrismaUserOnboardingRepository implements IUserOnboardingRepository {
  constructor(private readonly prisma: PrismaUserOnboardingClient) {}

  async findByUserId(userId: string): Promise<UserOnboardingRecord | null> {
    const row = await this.prisma.userOnboarding.findUnique({
      where: { userId },
    });
    return row ? mapRow(row) : null;
  }

  async upsertPatch(
    userId: string,
    patch: UserOnboardingPatchData,
    now: Date = new Date(),
  ): Promise<UserOnboardingRecord> {
    const prismaGoals = patch.primaryGoals?.map((goal) => PrismaOnboardingGoal[goal]);

    const row = await this.prisma.userOnboarding.upsert({
      where: { userId },
      create: {
        userId,
        primaryGoals: prismaGoals ?? [],
        welcomeCompletedAt: patch.welcomeCompletedAt ?? null,
        tourCompletedAt: patch.tourCompletedAt ?? null,
        checklistDismissedAt: patch.checklistDismissedAt ?? null,
        completedAt: patch.completedAt ?? null,
        createdAt: now,
        updatedAt: now,
      },
      update: {
        ...(prismaGoals !== undefined ? { primaryGoals: prismaGoals } : {}),
        ...(patch.welcomeCompletedAt !== undefined
          ? { welcomeCompletedAt: patch.welcomeCompletedAt }
          : {}),
        ...(patch.tourCompletedAt !== undefined
          ? { tourCompletedAt: patch.tourCompletedAt }
          : {}),
        ...(patch.checklistDismissedAt !== undefined
          ? { checklistDismissedAt: patch.checklistDismissedAt }
          : {}),
        ...(patch.completedAt !== undefined ? { completedAt: patch.completedAt } : {}),
        updatedAt: now,
      },
    });

    return mapRow(row);
  }

  async getUserProgressCounts(userId: string): Promise<OnboardingProgressCounts> {
    const [
      accountRow,
      transactionRow,
      recurringRow,
      budgetRow,
      goalRow,
      groupMemberRow,
      friendshipRow,
    ] = await Promise.all([
      this.prisma.account.findFirst({
        where: { userId, status: PrismaAccountStatus.ACTIVE },
        select: { id: true },
      }),
      this.prisma.transaction.findFirst({
        where: { userId, deletedAt: null },
        select: { id: true },
      }),
      this.prisma.recurringTransaction.findFirst({
        where: { userId, deletedAt: null },
        select: { id: true },
      }),
      this.prisma.budget.findFirst({ where: { userId }, select: { id: true } }),
      this.prisma.goal.findFirst({ where: { userId }, select: { id: true } }),
      this.prisma.groupMember.findFirst({
        where: { userId, status: PrismaGroupMemberStatus.ACCEPTED },
        select: { id: true },
      }),
      this.prisma.friendship.findFirst({
        where: {
          OR: [{ requesterId: userId }, { addresseeId: userId }],
          status: {
            in: [PrismaFriendshipStatus.PENDING, PrismaFriendshipStatus.ACCEPTED],
          },
        },
        select: { id: true },
      }),
    ]);

    return {
      accountsCount: accountRow ? 1 : 0,
      transactionsCount: transactionRow ? 1 : 0,
      recurringCount: recurringRow ? 1 : 0,
      budgetsCount: budgetRow ? 1 : 0,
      goalsCount: goalRow ? 1 : 0,
      groupsOrFriendsCount: groupMemberRow || friendshipRow ? 1 : 0,
    };
  }
}

function mapRow(row: {
  userId: string;
  primaryGoals: string[];
  welcomeCompletedAt: Date | null;
  tourCompletedAt: Date | null;
  checklistDismissedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): UserOnboardingRecord {
  return {
    userId: row.userId,
    primaryGoals: row.primaryGoals as OnboardingGoal[],
    welcomeCompletedAt: row.welcomeCompletedAt,
    tourCompletedAt: row.tourCompletedAt,
    checklistDismissedAt: row.checklistDismissedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
