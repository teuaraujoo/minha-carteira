import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { GroupContribution } from "../../domain/entities/group-contribution.entity.js";
import { ContributionKind } from "../../domain/enums/group.enums.js";
import type {
  GroupContributionSeriesItem,
  GroupContributionWithDetails,
  IGroupContributionRepository,
  RecordGroupContributionInput,
  RecordGroupContributionResult,
} from "../../domain/interfaces/group-contribution-repository.interface.js";

function mapContribution(row: {
  id: string;
  groupId: string;
  userId: string;
  accountId: string | null;
  kind?: string;
  transactionId: string | null;
  reversedContributionId?: string | null;
  amount: { toNumber?: () => number } | number | string;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}): GroupContribution {
  return new GroupContribution({
    id: row.id,
    groupId: row.groupId,
    userId: row.userId,
    accountId: row.accountId,
    kind: (row.kind as ContributionKind | undefined) ?? ContributionKind.CONTRIBUTION,
    transactionId: row.transactionId,
    reversedContributionId: row.reversedContributionId ?? null,
    amount: Number(row.amount),
    description: row.description,
    contributedAt: row.contributedAt,
    createdAt: row.createdAt,
  });
}

export class PrismaGroupContributionRepository implements IGroupContributionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findActiveAccountForUser(accountId: string, userId: string): Promise<{ id: string; name: string } | null> {
    return this.prisma.account.findFirst({
      where: { id: accountId, userId, status: "ACTIVE" },
      select: { id: true, name: true },
    });
  }

  async recordContributionWithTransaction(input: RecordGroupContributionInput): Promise<RecordGroupContributionResult> {
    return this.prisma.$transaction(async (tx) => {
      const activeGroup = await tx.group.findFirst({
        where: { id: input.groupId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!activeGroup) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Só é possível registrar contribuições em grupos ativos.",
        });
      }

      const activeMember = await tx.groupMember.findFirst({
        where: { groupId: input.groupId, userId: input.userId, status: "ACCEPTED" },
        select: { id: true },
      });
      if (!activeMember) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Apenas participantes ativos do grupo podem registrar contribuições.",
        });
      }

      const accountDebit = await tx.account.updateMany({
        where: {
          id: input.accountId,
          userId: input.userId,
          status: "ACTIVE",
          currentBalance: { gte: input.amount },
        },
        data: {
          currentBalance: { decrement: input.amount },
        },
      });
      if (accountDebit.count === 0) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Conta ativa não encontrada ou saldo insuficiente para esta contribuição.",
        });
      }

      await tx.transaction.create({
        data: {
          id: input.transactionId,
          userId: input.userId,
          accountId: input.accountId,
          categoryId: null,
          description: input.transactionDescription,
          amount: input.amount,
          type: "EXPENSE",
          status: "CONFIRMED",
          transactionDate: input.contributedAt,
          notes: input.description,
          confirmedAt: input.contributedAt,
        },
      });

      const contributionRow = await tx.groupContribution.create({
        data: {
          id: input.contributionId,
          groupId: input.groupId,
          userId: input.userId,
          accountId: input.accountId,
          transactionId: input.transactionId,
          amount: input.amount,
          description: input.description,
          contributedAt: input.contributedAt,
        },
        include: {
          user: { select: { id: true, name: true, username: true } },
          account: { select: { id: true, name: true } },
        },
      });

      const updatedGroup = await tx.group.update({
        where: { id: input.groupId },
        data: {
          amount: { increment: input.amount },
        },
        select: { amount: true },
      });

      return {
        contribution: {
          contribution: mapContribution(contributionRow),
          user: contributionRow.user,
          account: contributionRow.account,
        },
        updatedGroupAmount: Number(updatedGroup.amount),
      };
    });
  }

  async listByGroup(params: {
    groupId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GroupContributionWithDetails[]; total: number }> {
    const where = { groupId: params.groupId };

    const [rows, total] = await Promise.all([
      this.prisma.groupContribution.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, username: true } },
          account: { select: { id: true, name: true } },
        },
        orderBy: { contributedAt: "desc" },
        skip: params.offset,
        take: params.limit,
      }),
      this.prisma.groupContribution.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        contribution: mapContribution(row),
        user: row.user,
        account: row.account,
      })),
      total,
    };
  }

  async getSeriesByGroup(groupId: string): Promise<GroupContributionSeriesItem[]> {
    const rows = await this.prisma.groupContribution.findMany({
      where: { groupId },
      select: { contributedAt: true, amount: true, kind: true },
      orderBy: { contributedAt: "asc" },
    });

    const dailyMap = new Map<string, number>();
    for (const row of rows) {
      const dateKey = row.contributedAt.toISOString().slice(0, 10);
      const current = dailyMap.get(dateKey) ?? 0;
      const signedAmount =
        row.kind === ContributionKind.REVERSAL ? -Number(row.amount) : Number(row.amount);
      dailyMap.set(dateKey, Math.round((current + signedAmount) * 100) / 100);
    }

    let cumulative = 0;
    return Array.from(dailyMap.entries()).map(([date, totalAmount]) => {
      cumulative = Math.max(0, Math.round((cumulative + totalAmount) * 100) / 100);
      return {
        date,
        totalAmount,
        cumulativeAmount: cumulative,
      };
    });
  }
}
