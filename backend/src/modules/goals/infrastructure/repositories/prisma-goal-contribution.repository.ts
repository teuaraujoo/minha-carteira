import { Prisma, type PrismaClient } from "../../../../../generated/prisma/client.js";
import { applyDualAccountTransferBalances } from "../../../../shared/infrastructure/database/account-balance-transfer.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { GoalContribution } from "../../domain/entities/goal-contribution.entity.js";
import { ContributionKind, GoalContributionMode } from "../../domain/enums/goal.enums.js";
import type {
  GoalContributionSeriesItem,
  GoalContributionWithAccount,
  IGoalContributionRepository,
  RecordGoalContributionInput,
  RecordGoalContributionResult,
  ReverseGoalContributionInput,
  ReverseGoalContributionResult,
} from "../../domain/interfaces/goal-contribution-repository.interface.js";
import { mapGoalRow } from "./prisma-goal.repository.js";

function mapContribution(row: {
  id: string;
  goalId: string;
  userId: string;
  mode?: string;
  accountId: string | null;
  destinationAccountId?: string | null;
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
    mode: (row.mode as GoalContributionMode | undefined) ?? GoalContributionMode.EXPENSE,
    accountId: row.accountId,
    destinationAccountId: row.destinationAccountId ?? null,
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
    const mode = input.mode ?? GoalContributionMode.EXPENSE;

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

      if (mode === GoalContributionMode.EXPENSE) {
        if (!input.accountId || !input.transactionId) {
          throw new AppError({
            status: 400,
            code: ErrorCode.VALIDATION_ERROR,
            message: "Selecione uma conta de origem para este aporte.",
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
            categoryId: input.categoryId ?? null,
            description: input.transactionDescription,
            amount: input.amount,
            type: "EXPENSE",
            status: "CONFIRMED",
            transactionDate: input.contributedAt,
            notes: input.description,
            confirmedAt: input.contributedAt,
          },
        });
      } else if (mode === GoalContributionMode.TRANSFER) {
        if (!input.accountId || !input.destinationAccountId || !input.transactionId) {
          throw new AppError({
            status: 400,
            code: ErrorCode.VALIDATION_ERROR,
            message: "Informe conta de origem e conta de destino válidas para o aporte por transferência.",
          });
        }

        await applyDualAccountTransferBalances(tx, {
          userId: input.userId,
          originAccountId: input.accountId,
          destinationAccountId: input.destinationAccountId,
          amount: input.amount,
          direction: "apply",
          updatedAt: input.contributedAt,
          requireActiveAccounts: true,
          requireOriginSufficientBalance: true,
          insufficientBalanceMessage:
            "Conta de origem ativa não encontrada ou saldo insuficiente para esta contribuição.",
          inactiveAccountMessage: "A conta de destino selecionada está inativa ou não foi encontrada.",
        });

        await tx.transaction.create({
          data: {
            id: input.transactionId,
            userId: input.userId,
            accountId: input.accountId,
            destinationAccountId: input.destinationAccountId,
            categoryId: input.categoryId ?? null,
            description: input.transactionDescription,
            amount: input.amount,
            type: "TRANSFER",
            status: "CONFIRMED",
            transactionDate: input.contributedAt,
            notes: input.description,
            confirmedAt: input.contributedAt,
          },
        });
      } else if (input.accountId !== null) {
        const refAccount = await tx.account.findFirst({
          where: {
            id: input.accountId,
            userId: input.userId,
            status: "ACTIVE",
          },
          select: { id: true },
        });
        if (!refAccount) {
          throw new AppError({
            status: 409,
            code: ErrorCode.CONFLICT,
            message: "A conta selecionada está inativa ou não foi encontrada.",
          });
        }
      }

      const contributionRow = await tx.goalContribution.create({
        data: {
          id: input.contributionId,
          goalId: input.goalId,
          userId: input.userId,
          mode,
          accountId: input.accountId,
          destinationAccountId: mode === GoalContributionMode.TRANSFER ? (input.destinationAccountId ?? null) : null,
          transactionId: mode === GoalContributionMode.RECORD_ONLY ? null : input.transactionId,
          amount: input.amount,
          description: input.description,
          contributedAt: input.contributedAt,
        },
        include: {
          account: { select: { id: true, name: true } },
          destinationAccount: { select: { id: true, name: true } },
          reversal: { select: { id: true } },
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
          destinationAccount: contributionRow.destinationAccount,
          isReversed: Boolean(contributionRow.reversal),
        },
        updatedGoal: mapGoalRow(updatedGoalRow),
      };
    });
  }

  async reverseContribution(
    input: ReverseGoalContributionInput,
  ): Promise<ReverseGoalContributionResult> {
    return this.prisma.$transaction(async (tx) => {
      const goal = await tx.goal.findFirst({
        where: { id: input.goalId, userId: input.userId },
      });
      if (!goal) {
        throw new AppError({
          status: 404,
          code: ErrorCode.NOT_FOUND,
          message: "Meta não encontrada.",
        });
      }
      if (goal.status === "CONVERTED") {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Metas convertidas em grupo não permitem estorno direto de contribuições.",
        });
      }

      const contribution = await tx.goalContribution.findFirst({
        where: {
          id: input.contributionId,
          goalId: input.goalId,
          userId: input.userId,
        },
        include: {
          account: { select: { id: true, name: true } },
          destinationAccount: { select: { id: true, name: true } },
          reversal: { select: { id: true } },
        },
      });
      if (!contribution) {
        throw new AppError({
          status: 404,
          code: ErrorCode.NOT_FOUND,
          message: "Contribuição não encontrada.",
        });
      }
      if (contribution.kind !== ContributionKind.CONTRIBUTION) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Apenas aportes podem ser estornados.",
        });
      }
      if (contribution.transactionId !== null) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message:
            "Contribuições vinculadas a uma transação devem ser estornadas excluindo a transação correspondente.",
        });
      }
      if (contribution.reversal !== null) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Esta contribuição já foi estornada.",
        });
      }

      const reversalAmount = Number(contribution.amount).toFixed(2);
      const reversalRow = await tx.goalContribution.create({
        data: {
          id: input.reversalId,
          goalId: input.goalId,
          userId: input.userId,
          mode: GoalContributionMode.RECORD_ONLY,
          accountId: contribution.accountId,
          destinationAccountId: null,
          kind: ContributionKind.REVERSAL,
          transactionId: null,
          reversedContributionId: contribution.id,
          amount: reversalAmount,
          description: "Estorno de aporte registrado manualmente",
          contributedAt: input.reversedAt,
        },
        include: {
          account: { select: { id: true, name: true } },
          destinationAccount: { select: { id: true, name: true } },
          reversal: { select: { id: true } },
        },
      });

      if (typeof tx.$executeRaw === "function") {
        // Atualização atômica em SQL garante piso 0 e preserva status e completed_at intactos.
        await tx.$executeRaw(Prisma.sql`
          UPDATE "goals"
          SET "current_amount" = GREATEST(0, "current_amount" - ${reversalAmount}::decimal),
              "updated_at" = ${input.reversedAt}
          WHERE "id" = ${input.goalId}::uuid
            AND "user_id" = ${input.userId}::uuid
        `);
      } else {
        const nextCurrentAmount = Math.max(
          0,
          Number((Number(goal.currentAmount) - Number(contribution.amount)).toFixed(2)),
        );
        await tx.goal.update({
          where: { id: input.goalId },
          data: {
            currentAmount: nextCurrentAmount.toFixed(2),
          },
        });
      }

      const updatedGoalRow = await tx.goal.findUniqueOrThrow({
        where: { id: input.goalId },
      });

      return {
        reversal: {
          contribution: mapContribution(reversalRow),
          account: reversalRow.account,
          destinationAccount: reversalRow.destinationAccount,
          isReversed: false,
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
          destinationAccount: { select: { id: true, name: true } },
          reversal: { select: { id: true } },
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
        destinationAccount: row.destinationAccount,
        isReversed: Boolean(row.reversal),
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
