import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { GoalContribution } from "../../domain/entities/goal-contribution.entity.js";
import { ContributionKind } from "../../domain/enums/goal.enums.js";
import type {
  GoalContributionSeriesItem,
  GoalContributionWithAccount,
  IGoalContributionRepository,
  RecordGoalContributionInput,
  RecordGoalContributionResult,
} from "../../domain/interfaces/goal-contribution-repository.interface.js";
import { mapGoalRow } from "./prisma-goal.repository.js";

function mapContribution(row: {
  id: string;
  goalId: string;
  userId: string;
  accountId: string | null;
  kind?: string;
  transactionId: string | null;
  reversedContributionId?: string | null;
  amount: { toNumber?: () => number } | number | string;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}): GoalContribution {
  return new GoalContribution({
    id: row.id,
    goalId: row.goalId,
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

export class PrismaGoalContributionRepository implements IGoalContributionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recordContributionWithTransaction(
    input: RecordGoalContributionInput,
  ): Promise<RecordGoalContributionResult> {
    return this.prisma.$transaction(async (tx) => {
      // Incremento atômico condicional garante que duas contribuições concorrentes
      // não ultrapassem a transição para COMPLETED enquanto a meta ainda estava ACTIVE
      const goalIncrement = await tx.goal.updateMany({
        where: { id: input.goalId, userId: input.userId, status: "ACTIVE" },
        data: {
          currentAmount: { increment: input.amount },
        },
      });
      if (goalIncrement.count === 0) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Só é possível registrar contribuições em metas ativas.",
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

      const contributionRow = await tx.goalContribution.create({
        data: {
          id: input.contributionId,
          goalId: input.goalId,
          userId: input.userId,
          accountId: input.accountId,
          transactionId: input.transactionId,
          amount: input.amount,
          description: input.description,
          contributedAt: input.contributedAt,
        },
        include: {
          account: { select: { id: true, name: true } },
        },
      });

      let updatedGoalRow = await tx.goal.findUniqueOrThrow({
        where: { id: input.goalId },
      });

      // Conclui a meta automaticamente ao atingir ou ultrapassar o valor-alvo
      if (
        updatedGoalRow.status === "ACTIVE" &&
        updatedGoalRow.targetAmount !== null &&
        Number(updatedGoalRow.currentAmount) >= Number(updatedGoalRow.targetAmount)
      ) {
        await tx.goal.updateMany({
          where: { id: input.goalId, status: "ACTIVE" },
          data: {
            status: "COMPLETED",
            completedAt: new Date(),
          },
        });
        updatedGoalRow = await tx.goal.findUniqueOrThrow({
          where: { id: input.goalId },
        });
      }

      return {
        contribution: {
          contribution: mapContribution(contributionRow),
          account: contributionRow.account,
        },
        updatedGoal: mapGoalRow(updatedGoalRow),
      };
    });
  }

  async listByGoal(params: {
    goalId: string;
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GoalContributionWithAccount[]; total: number }> {
    const where = { goalId: params.goalId, userId: params.userId };

    const [rows, total] = await Promise.all([
      this.prisma.goalContribution.findMany({
        where,
        include: {
          account: { select: { id: true, name: true } },
        },
        orderBy: { contributedAt: "desc" },
        skip: params.offset,
        take: params.limit,
      }),
      this.prisma.goalContribution.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        contribution: mapContribution(row),
        account: row.account,
      })),
      total,
    };
  }

  async getSeriesByGoal(goalId: string, userId: string): Promise<GoalContributionSeriesItem[]> {
    const rows = await this.prisma.goalContribution.findMany({
      where: { goalId, userId },
      select: { amount: true, kind: true, contributedAt: true },
      orderBy: { contributedAt: "asc" },
    });

    const dailyMap = new Map<string, number>();
    for (const row of rows) {
      const dayKey = row.contributedAt.toISOString().slice(0, 10);
      const signedAmount =
        row.kind === ContributionKind.REVERSAL ? -Number(row.amount) : Number(row.amount);
      dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + signedAmount);
    }

    let runningTotal = 0;
    return Array.from(dailyMap.entries()).map(([date, totalAmount]) => {
      const roundedDay = Math.round(totalAmount * 100) / 100;
      runningTotal = Math.max(0, Math.round((runningTotal + roundedDay) * 100) / 100);
      return {
        date,
        totalAmount: roundedDay,
        cumulativeAmount: runningTotal,
      };
    });
  }
}
