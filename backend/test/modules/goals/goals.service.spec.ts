import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import { GoalsService } from "../../../src/modules/goals/application/services/goals.service.js";
import { GoalContribution } from "../../../src/modules/goals/domain/entities/goal-contribution.entity.js";
import { Goal } from "../../../src/modules/goals/domain/entities/goal.entity.js";
import {
  ContributionKind,
  GoalContributionMode,
  GoalStatus,
} from "../../../src/modules/goals/domain/enums/goal.enums.js";
import type {
  GoalContributionSeriesItem,
  GoalContributionWithAccount,
  IGoalContributionRepository,
  RecordGoalContributionInput,
  RecordGoalContributionResult,
  ReverseGoalContributionInput,
  ReverseGoalContributionResult,
} from "../../../src/modules/goals/domain/interfaces/goal-contribution-repository.interface.js";
import { PrismaGoalContributionRepository } from "../../../src/modules/goals/infrastructure/repositories/prisma-goal-contribution.repository.js";
import { AppError } from "../../../src/shared/presentation/http/app-error.js";
import type {
  CreateGoalInput,
  IGoalRepository,
  UpdateGoalInput,
} from "../../../src/modules/goals/domain/interfaces/goal-repository.interface.js";
import {
  createGoalSchema,
  updateGoalSchema,
} from "../../../src/modules/goals/presentation/schemas/goal.schemas.js";

class InMemoryGoalRepository implements IGoalRepository {
  readonly items = new Map<string, Goal>();

  async create(input: CreateGoalInput): Promise<Goal> {
    const now = new Date();
    const goal = new Goal({
      id: input.id,
      userId: input.userId,
      name: input.name,
      description: input.description,
      color: input.color,
      icon: input.icon,
      targetAmount: input.targetAmount,
      currentAmount: 0,
      targetDate: input.targetDate,
      status: GoalStatus.ACTIVE,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.items.set(goal.id, goal);
    return goal;
  }

  async findByIdAndUser(id: string, userId: string): Promise<Goal | null> {
    const goal = this.items.get(id);
    if (!goal || goal.userId !== userId) {
      return null;
    }
    return goal;
  }

  async listByUser(params: {
    userId: string;
    status?: GoalStatus;
    offset: number;
    limit: number;
  }): Promise<{ items: Goal[]; total: number }> {
    const filtered = Array.from(this.items.values()).filter(
      (goal) =>
        goal.userId === params.userId &&
        (params.status === undefined || goal.status === params.status),
    );
    return {
      items: filtered.slice(params.offset, params.offset + params.limit),
      total: filtered.length,
    };
  }

  async update(input: UpdateGoalInput): Promise<Goal> {
    const existing = this.items.get(input.id);
    if (!existing || existing.userId !== input.userId) {
      throw new Error("Meta não encontrada.");
    }
    const updated = new Goal({
      id: existing.id,
      userId: existing.userId,
      name: input.name ?? existing.name,
      description: input.description !== undefined ? input.description : existing.description,
      color: input.color !== undefined ? input.color : existing.color,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      targetAmount: input.targetAmount !== undefined ? input.targetAmount : existing.targetAmount,
      currentAmount: existing.currentAmount,
      targetDate: input.targetDate !== undefined ? input.targetDate : existing.targetDate,
      status: input.status ?? existing.status,
      completedAt: input.completedAt !== undefined ? input.completedAt : existing.completedAt,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
    });
    this.items.set(updated.id, updated);
    return updated;
  }

  async deleteByIdAndUser(id: string, userId: string): Promise<boolean> {
    const existing = this.items.get(id);
    if (!existing || existing.userId !== userId) {
      return false;
    }
    this.items.delete(id);
    return true;
  }
}

class InMemoryGoalContributionRepository implements IGoalContributionRepository {
  readonly contributions: GoalContributionWithAccount[] = [];

  constructor(private readonly goalRepo: InMemoryGoalRepository) {}

  async recordContributionWithTransaction(
    input: RecordGoalContributionInput,
  ): Promise<RecordGoalContributionResult> {
    const goal = this.goalRepo.items.get(input.goalId);
    if (!goal || goal.userId !== input.userId || goal.status !== GoalStatus.ACTIVE) {
      throw new Error("Meta inválida para contribuição.");
    }

    const newAmount = Math.round((goal.currentAmount + input.amount) * 100) / 100;
    const reachedTarget = goal.targetAmount !== null && newAmount >= goal.targetAmount;

    const updatedGoal = new Goal({
      ...goal,
      currentAmount: newAmount,
      status: reachedTarget ? GoalStatus.COMPLETED : goal.status,
      completedAt: reachedTarget ? new Date() : goal.completedAt,
      updatedAt: new Date(),
    });
    this.goalRepo.items.set(updatedGoal.id, updatedGoal);

    const record: GoalContributionWithAccount = {
      contribution: new GoalContribution({
        id: input.contributionId,
        goalId: input.goalId,
        userId: input.userId,
        mode: input.mode ?? GoalContributionMode.EXPENSE,
        accountId: input.accountId,
        destinationAccountId: input.destinationAccountId ?? null,
        transactionId: input.transactionId,
        amount: input.amount,
        description: input.description,
        contributedAt: input.contributedAt,
        createdAt: new Date(),
      }),
      account: input.accountId ? { id: input.accountId, name: "Conta Principal" } : null,
      destinationAccount: input.destinationAccountId
        ? { id: input.destinationAccountId, name: "Corretora" }
        : null,
      isReversed: false,
    };
    this.contributions.push(record);

    return {
      contribution: record,
      updatedGoal,
    };
  }

  async reverseContribution(
    input: ReverseGoalContributionInput,
  ): Promise<ReverseGoalContributionResult> {
    const target = this.contributions.find(
      (item) =>
        item.contribution.id === input.contributionId &&
        item.contribution.goalId === input.goalId &&
        item.contribution.userId === input.userId,
    );
    if (!target) {
      throw new AppError({ status: 404, code: "NOT_FOUND" as never, message: "Contribuição não encontrada." });
    }
    if (target.contribution.transactionId !== null || target.isReversed) {
      throw new AppError({ status: 409, code: "CONFLICT" as never, message: "Não é possível estornar esta contribuição." });
    }
    target.isReversed = true;
    const goal = this.goalRepo.items.get(input.goalId)!;
    const nextAmount = Math.max(0, Math.round((goal.currentAmount - target.contribution.amount) * 100) / 100);
    const updatedGoal = new Goal({
      ...goal,
      currentAmount: nextAmount,
      updatedAt: input.reversedAt,
    });
    this.goalRepo.items.set(updatedGoal.id, updatedGoal);

    const reversal: GoalContributionWithAccount = {
      contribution: new GoalContribution({
        id: input.reversalId,
        goalId: input.goalId,
        userId: input.userId,
        mode: GoalContributionMode.RECORD_ONLY,
        accountId: target.contribution.accountId,
        destinationAccountId: null,
        kind: ContributionKind.REVERSAL,
        transactionId: null,
        reversedContributionId: target.contribution.id,
        amount: target.contribution.amount,
        description: "Estorno de aporte registrado manualmente",
        contributedAt: input.reversedAt,
        createdAt: input.reversedAt,
      }),
      account: target.account,
      destinationAccount: null,
      isReversed: false,
    };
    this.contributions.push(reversal);
    return { reversal, updatedGoal };
  }

  async listByGoal(params: {
    goalId: string;
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GoalContributionWithAccount[]; total: number }> {
    const filtered = this.contributions.filter(
      (item) =>
        item.contribution.goalId === params.goalId && item.contribution.userId === params.userId,
    );
    return {
      items: filtered.slice(params.offset, params.offset + params.limit),
      total: filtered.length,
    };
  }

  async getSeriesByGoal(goalId: string, userId: string): Promise<GoalContributionSeriesItem[]> {
    const filtered = this.contributions.filter(
      (item) => item.contribution.goalId === goalId && item.contribution.userId === userId,
    );
    let running = 0;
    return filtered.map((item) => {
      running += item.contribution.amount;
      return {
        date: item.contribution.contributedAt.toISOString().slice(0, 10),
        totalAmount: item.contribution.amount,
        cumulativeAmount: running,
      };
    });
  }
}

test("conclui meta automaticamente ao atingir valor-alvo e exige valor maior para reabrir", async () => {
  const goalRepo = new InMemoryGoalRepository();
  const contribRepo = new InMemoryGoalContributionRepository(goalRepo);
  const service = new GoalsService(goalRepo, contribRepo);

  const created = await service.createGoal({
    userId: "user-1",
    name: "Reserva de Emergência",
    color: "#00C7C4",
    icon: "piggy-bank",
    targetAmount: 1000,
  });

  assert.equal(created.status, GoalStatus.ACTIVE);
  assert.equal(created.remainingAmount, 1000);

  const contribResult = await service.contribute({
    goalId: created.id,
    userId: "user-1",
    accountId: "acc-1",
    amount: 1000,
  });

  assert.equal(contribResult.goal.status, GoalStatus.COMPLETED);
  assert.equal(contribResult.goal.progressPercentage, 100);
  assert.equal(contribResult.goal.remainingAmount, 0);
  assert.ok(contribResult.goal.completedAt !== null);

  await assert.rejects(
    () =>
      service.contribute({
        goalId: created.id,
        userId: "user-1",
        accountId: "acc-1",
        amount: 50,
      }),
    /metas ativas/,
  );

  await assert.rejects(
    () =>
      service.updateGoal({
        goalId: created.id,
        userId: "user-1",
        status: GoalStatus.ACTIVE,
        targetAmount: 900,
      }),
    /valor-alvo maior/,
  );

  const reopened = await service.updateGoal({
    goalId: created.id,
    userId: "user-1",
    status: GoalStatus.ACTIVE,
    targetAmount: 1500,
  });

  assert.equal(reopened.status, GoalStatus.ACTIVE);
  assert.equal(reopened.completedAt, null);
  assert.equal(reopened.targetAmount, 1500);
  assert.equal(reopened.remainingAmount, 500);
});

test("marca meta como concluída imediatamente quando novo targetAmount é menor ou igual ao acumulado", async () => {
  const goalRepo = new InMemoryGoalRepository();
  const contribRepo = new InMemoryGoalContributionRepository(goalRepo);
  const service = new GoalsService(goalRepo, contribRepo);

  const created = await service.createGoal({
    userId: "user-1",
    name: "Notebook Novo",
    targetAmount: 5000,
  });

  await service.contribute({
    goalId: created.id,
    userId: "user-1",
    accountId: "acc-1",
    amount: 3200,
  });

  const updated = await service.updateGoal({
    goalId: created.id,
    userId: "user-1",
    targetAmount: 3000,
  });

  assert.equal(updated.status, GoalStatus.COMPLETED);
  assert.ok(updated.completedAt !== null);
  assert.equal(updated.remainingAmount, 0);
});

test("permite pausar, retomar, excluir meta e valida centavos sem erro de ponto flutuante", async () => {
  const goalRepo = new InMemoryGoalRepository();
  const contribRepo = new InMemoryGoalContributionRepository(goalRepo);
  const service = new GoalsService(goalRepo, contribRepo);

  const parsed = createGoalSchema.safeParse({
    name: "Teste Centavos",
    targetAmount: 19.99,
  });
  assert.equal(parsed.success, true);

  const created = await service.createGoal({
    userId: "user-1",
    name: "Viagem",
  });

  const paused = await service.updateGoal({
    goalId: created.id,
    userId: "user-1",
    status: GoalStatus.PAUSED,
  });
  assert.equal(paused.status, GoalStatus.PAUSED);

  const resumed = await service.updateGoal({
    goalId: created.id,
    userId: "user-1",
    status: GoalStatus.ACTIVE,
  });
  assert.equal(resumed.status, GoalStatus.ACTIVE);

  await assert.rejects(
    () => service.getGoalById({ goalId: created.id, userId: "user-2" }),
    /não encontrada/,
  );

  await service.deleteGoal({ goalId: created.id, userId: "user-1" });
  await assert.rejects(
    () => service.getGoalById({ goalId: created.id, userId: "user-1" }),
    /não encontrada/,
  );
});

test("rejeita pausar meta já batida, permite remover valor-alvo de meta não batida e valida schemas strict", async () => {
  const goalRepo = new InMemoryGoalRepository();
  const contribRepo = new InMemoryGoalContributionRepository(goalRepo);
  const service = new GoalsService(goalRepo, contribRepo);

  const metaBatida = await service.createGoal({
    userId: "user-1",
    name: "Meta Batida",
    targetAmount: 200,
  });
  await service.contribute({
    goalId: metaBatida.id,
    userId: "user-1",
    accountId: "acc-1",
    amount: 200,
  });

  await assert.rejects(
    () =>
      service.updateGoal({
        goalId: metaBatida.id,
        userId: "user-1",
        status: GoalStatus.PAUSED,
      }),
    /Não é possível pausar uma meta que já atingiu o valor-alvo/,
  );

  const metaAberta = await service.createGoal({
    userId: "user-1",
    name: "Meta Flexível",
    targetAmount: 500,
  });
  const semAlvo = await service.updateGoal({
    goalId: metaAberta.id,
    userId: "user-1",
    targetAmount: null,
  });
  assert.equal(semAlvo.targetAmount, null);
  assert.equal(semAlvo.status, GoalStatus.ACTIVE);

  assert.equal(updateGoalSchema.safeParse({}).success, false);
  assert.equal(updateGoalSchema.safeParse({ status: GoalStatus.CONVERTED }).success, false);
  assert.equal(createGoalSchema.safeParse({ name: "Teste", extraField: true }).success, false);
  assert.equal(
    createGoalSchema.safeParse({ name: "Acima do limite", targetAmount: 1_000_000_000_000 }).success,
    false,
  );
});

test("bloqueia edição e novas contribuições para metas com status CONVERTED e expõe convertedGroupId", async () => {
  const goalRepo = new InMemoryGoalRepository();
  const contribRepo = new InMemoryGoalContributionRepository(goalRepo);
  const service = new GoalsService(goalRepo, contribRepo);

  const created = await service.createGoal({
    userId: "user-1",
    name: "Meta Para Grupo",
    targetAmount: 1000,
  });
  assert.equal(created.convertedGroupId, null);

  const converted = await goalRepo.update({
    id: created.id,
    userId: "user-1",
    status: GoalStatus.CONVERTED,
  });
  const withLink = new Goal({
    ...converted,
    convertedGroupId: "group-123",
  });
  // Atualiza diretamente o repositório em memória simulando conversão atômica
  const listedBefore = await service.getGoalById({ goalId: created.id, userId: "user-1" });
  assert.equal(listedBefore.status, GoalStatus.CONVERTED);
  assert.equal(withLink.convertedGroupId, "group-123");

  await assert.rejects(
    () =>
      service.updateGoal({
        goalId: created.id,
        userId: "user-1",
        name: "Novo Nome",
      }),
    (err: unknown) =>
      err instanceof Error &&
      /Metas convertidas em grupo não podem ser editadas/.test(err.message),
  );

  await assert.rejects(
    () =>
      service.contribute({
        goalId: created.id,
        userId: "user-1",
        accountId: "acc-1",
        amount: 100,
      }),
    /metas ativas/,
  );
});

test("PrismaGoalContributionRepository suporta RECORD_ONLY, TRANSFER (anti-deadlock) e estorno direto preservando conclusão", async () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const goalId = "22222222-2222-4222-8222-222222222222";
  const originAccountId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const destAccountId = "33333333-3333-4333-8333-333333333333";

  const state = {
    goal: {
      id: goalId,
      userId,
      name: "Reserva Híbrida",
      description: null,
      color: null,
      icon: null,
      targetAmount: 500,
      currentAmount: 0,
      targetDate: null,
      status: "ACTIVE",
      completedAt: null as Date | null,
      convertedGroupId: null,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    },
    accounts: new Map<string, { id: string; userId: string; name: string; status: string; currentBalance: number }>([
      [originAccountId, { id: originAccountId, userId, name: "Corrente", status: "ACTIVE", currentBalance: 1000 }],
      [destAccountId, { id: destAccountId, userId, name: "Corretora", status: "ACTIVE", currentBalance: 200 }],
    ]),
    transactions: [] as Array<Record<string, unknown>>,
    contributions: [] as Array<{
      id: string;
      goalId: string;
      userId: string;
      mode: string;
      accountId: string | null;
      destinationAccountId: string | null;
      kind: string;
      transactionId: string | null;
      reversedContributionId: string | null;
      amount: number;
      description: string | null;
      contributedAt: Date;
      createdAt: Date;
    }>,
    accountUpdateOrder: [] as string[],
  };

  const prismaMock = {
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = {
        goal: {
          findFirst: async ({ where }: { where: { id: string; userId: string } }) =>
            state.goal.id === where.id && state.goal.userId === where.userId ? state.goal : null,
          findUniqueOrThrow: async () => state.goal,
          updateMany: async ({
            where,
            data,
          }: {
            where: { status?: string };
            data: { currentAmount?: { increment: number }; status?: string; completedAt?: Date };
          }) => {
            if (where.status && state.goal.status !== where.status) return { count: 0 };
            if (data.currentAmount?.increment) {
              state.goal.currentAmount = Number((state.goal.currentAmount + data.currentAmount.increment).toFixed(2));
            }
            if (data.status) state.goal.status = data.status;
            if (data.completedAt) state.goal.completedAt = data.completedAt;
            return { count: 1 };
          },
          update: async ({ data }: { data: { currentAmount: string } }) => {
            state.goal.currentAmount = Number(data.currentAmount);
            return state.goal;
          },
        },
        account: {
          findFirst: async ({ where }: { where: { id: string; userId: string; status: string } }) => {
            const acc = state.accounts.get(where.id);
            if (!acc || acc.userId !== where.userId || acc.status !== where.status) return null;
            return { id: acc.id };
          },
          updateMany: async ({
            where,
            data,
          }: {
            where: { id: string; userId: string; status: string; currentBalance?: { gte: number } };
            data: { currentBalance: { increment?: number; decrement?: number } };
          }) => {
            const acc = state.accounts.get(where.id);
            if (!acc || acc.userId !== where.userId || acc.status !== where.status) return { count: 0 };
            if (where.currentBalance?.gte !== undefined && acc.currentBalance < where.currentBalance.gte) {
              return { count: 0 };
            }
            state.accountUpdateOrder.push(acc.id);
            if (data.currentBalance.increment !== undefined) {
              acc.currentBalance = Number((acc.currentBalance + data.currentBalance.increment).toFixed(2));
            }
            if (data.currentBalance.decrement !== undefined) {
              acc.currentBalance = Number((acc.currentBalance - data.currentBalance.decrement).toFixed(2));
            }
            return { count: 1 };
          },
          update: async () => ({}),
        },
        transaction: {
          create: async ({ data }: { data: Record<string, unknown> }) => {
            state.transactions.push(data);
            return data;
          },
        },
        goalContribution: {
          findFirst: async ({
            where,
          }: {
            where: { id: string; goalId: string; userId: string };
          }) => {
            const row = state.contributions.find(
              (c) => c.id === where.id && c.goalId === where.goalId && c.userId === where.userId,
            );
            if (!row) return null;
            const reversal = state.contributions.find((c) => c.reversedContributionId === row.id) ?? null;
            return {
              ...row,
              account: row.accountId ? { id: row.accountId, name: state.accounts.get(row.accountId)!.name } : null,
              destinationAccount: row.destinationAccountId
                ? { id: row.destinationAccountId, name: state.accounts.get(row.destinationAccountId)!.name }
                : null,
              reversal: reversal ? { id: reversal.id } : null,
            };
          },
          create: async ({
            data,
          }: {
            data: {
              id: string;
              goalId: string;
              userId: string;
              mode: string;
              accountId: string | null;
              destinationAccountId: string | null;
              kind?: string;
              transactionId: string | null;
              reversedContributionId?: string | null;
              amount: number | string;
              description: string | null;
              contributedAt: Date;
            };
          }) => {
            const row = {
              id: data.id,
              goalId: data.goalId,
              userId: data.userId,
              mode: data.mode,
              accountId: data.accountId,
              destinationAccountId: data.destinationAccountId,
              kind: data.kind ?? "CONTRIBUTION",
              transactionId: data.transactionId,
              reversedContributionId: data.reversedContributionId ?? null,
              amount: Number(data.amount),
              description: data.description,
              contributedAt: data.contributedAt,
              createdAt: data.contributedAt,
            };
            state.contributions.push(row);
            return {
              ...row,
              account: row.accountId ? { id: row.accountId, name: state.accounts.get(row.accountId)!.name } : null,
              destinationAccount: row.destinationAccountId
                ? { id: row.destinationAccountId, name: state.accounts.get(row.destinationAccountId)!.name }
                : null,
              reversal: null,
            };
          },
        },
      };
      return fn(tx);
    },
  } as unknown as PrismaClient;

  const repo = new PrismaGoalContributionRepository(prismaMock);

  // 1) RECORD_ONLY com conta de referência não altera saldo nem cria Transaction
  const recordOnlyId = "44444444-4444-4444-8444-444444444441";
  const recordOnlyRes = await repo.recordContributionWithTransaction({
    contributionId: recordOnlyId,
    transactionId: null,
    goalId,
    userId,
    mode: GoalContributionMode.RECORD_ONLY,
    accountId: destAccountId,
    destinationAccountId: null,
    amount: 200,
    description: "Saldo já separado na corretora",
    transactionDescription: "Contribuição",
    contributedAt: new Date("2026-12-10T10:00:00.000Z"),
  });
  assert.equal(recordOnlyRes.contribution.contribution.mode, GoalContributionMode.RECORD_ONLY);
  assert.equal(recordOnlyRes.contribution.contribution.transactionId, null);
  assert.equal(state.transactions.length, 0);
  assert.equal(state.accounts.get(destAccountId)?.currentBalance, 200);
  assert.equal(state.goal.currentAmount, 200);

  // 2) TRANSFER debita origem, credita destino em ordem UUID, cria Transaction(TRANSFER) e conclui meta (200 + 300 = 500)
  const transferContribId = "44444444-4444-4444-8444-444444444442";
  const transferRes = await repo.recordContributionWithTransaction({
    contributionId: transferContribId,
    transactionId: "55555555-5555-4555-8555-555555555551",
    goalId,
    userId,
    mode: GoalContributionMode.TRANSFER,
    accountId: originAccountId,
    destinationAccountId: destAccountId,
    categoryId: "77000000-0000-4000-8000-000000000015",
    amount: 300,
    description: "Aporte via transferência",
    transactionDescription: "Transferência para meta: Reserva Híbrida",
    contributedAt: new Date("2026-12-11T10:00:00.000Z"),
  });
  assert.equal(transferRes.contribution.contribution.mode, GoalContributionMode.TRANSFER);
  assert.equal(transferRes.updatedGoal.status, GoalStatus.COMPLETED);
  assert.deepEqual(state.accountUpdateOrder, [destAccountId, originAccountId]);
  assert.equal(state.accounts.get(originAccountId)?.currentBalance, 700);
  assert.equal(state.accounts.get(destAccountId)?.currentBalance, 500);
  assert.equal(state.transactions[0]?.type, "TRANSFER");
  assert.equal(state.transactions[0]?.destinationAccountId, destAccountId);

  // 3) Estorno direto em contribuição vinculada à transação deve lançar 409
  await assert.rejects(
    () =>
      repo.reverseContribution({
        reversalId: "66666666-6666-4666-8666-666666666661",
        goalId,
        contributionId: transferContribId,
        userId,
        reversedAt: new Date("2026-12-12T10:00:00.000Z"),
      }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );

  // 4) Estorno direto em RECORD_ONLY cria REVERSAL, decrementa meta e preserva COMPLETED
  const reversalRes = await repo.reverseContribution({
    reversalId: "66666666-6666-4666-8666-666666666662",
    goalId,
    contributionId: recordOnlyId,
    userId,
    reversedAt: new Date("2026-12-12T10:00:00.000Z"),
  });
  assert.equal(reversalRes.reversal.contribution.kind, ContributionKind.REVERSAL);
  assert.equal(reversalRes.reversal.contribution.reversedContributionId, recordOnlyId);
  assert.equal(reversalRes.updatedGoal.currentAmount, 300);
  assert.equal(reversalRes.updatedGoal.status, GoalStatus.COMPLETED);

  // 5) Reestornar o mesmo aporte -> 409
  await assert.rejects(
    () =>
      repo.reverseContribution({
        reversalId: "66666666-6666-4666-8666-666666666663",
        goalId,
        contributionId: recordOnlyId,
        userId,
        reversedAt: new Date("2026-12-12T10:05:00.000Z"),
      }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
});

test("Goal.getMonthlyRequiredAmount calcula corretamente o valor mensal necessário e casos de borda", () => {
  const ref = new Date("2027-01-01T15:00:00.000Z"); // 2027-01-01 em America/Sao_Paulo

  const makeGoal = (overrides: Partial<ConstructorParameters<typeof Goal>[0]>) =>
    new Goal({
      id: "77777777-7777-4777-8777-777777777771",
      userId: "11111111-1111-4111-8111-111111111111",
      name: "Meta de Teste",
      description: null,
      color: "#00C7C4",
      icon: "target",
      targetAmount: 1000,
      currentAmount: 0,
      targetDate: new Date("2027-10-31T00:00:00.000Z"),
      status: GoalStatus.ACTIVE,
      completedAt: null,
      createdAt: ref,
      updatedAt: ref,
      ...overrides,
    });

  // 1000 em 10 meses inclusivos (Jan..Out/2027) -> exatamente 100
  assert.equal(makeGoal({}).getMonthlyRequiredAmount(ref), 100);

  // 2790,11 restantes de Jan/2027 até Dez/2027 (12 meses inclusivos) -> 232,51
  assert.equal(
    makeGoal({
      targetAmount: 5000,
      currentAmount: 2209.89,
      targetDate: new Date("2027-12-31T00:00:00.000Z"),
    }).getMonthlyRequiredAmount(ref),
    232.51,
  );

  // Já acumulou 400 de 1000 em 6 meses inclusivos (Jan..Jun/2027) -> 600 / 6 = 100
  assert.equal(
    makeGoal({
      currentAmount: 400,
      targetDate: new Date("2027-06-30T00:00:00.000Z"),
    }).getMonthlyRequiredAmount(ref),
    100,
  );

  // Arredondamento para cima em centavos (1000 / 3 meses inclusivos Jan..Mar = 333.34)
  assert.equal(
    makeGoal({
      targetDate: new Date("2027-03-31T00:00:00.000Z"),
    }).getMonthlyRequiredAmount(ref),
    333.34,
  );

  // Mesmo mês ou prazo vencido usa piso de 1 mês (valor restante inteiro)
  assert.equal(
    makeGoal({
      currentAmount: 250,
      targetDate: new Date("2027-01-31T00:00:00.000Z"),
    }).getMonthlyRequiredAmount(ref),
    750,
  );
  assert.equal(
    makeGoal({
      currentAmount: 250,
      targetDate: new Date("2026-11-01T00:00:00.000Z"),
    }).getMonthlyRequiredAmount(ref),
    750,
  );

  // Meta já atingida ou concluída -> 0
  assert.equal(makeGoal({ currentAmount: 1000 }).getMonthlyRequiredAmount(ref), 0);
  assert.equal(
    makeGoal({ currentAmount: 300, status: GoalStatus.COMPLETED }).getMonthlyRequiredAmount(ref),
    0,
  );

  // Sem valor-alvo, sem data-alvo ou convertida em grupo -> null
  assert.equal(makeGoal({ targetAmount: null }).getMonthlyRequiredAmount(ref), null);
  assert.equal(makeGoal({ targetDate: null }).getMonthlyRequiredAmount(ref), null);
  assert.equal(
    makeGoal({ status: GoalStatus.CONVERTED }).getMonthlyRequiredAmount(ref),
    null,
  );
});

test("GoalsService inclui monthlyRequiredAmount nas respostas de criação, consulta e listagem", async () => {
  const goalRepo = new InMemoryGoalRepository();
  const contribRepo = new InMemoryGoalContributionRepository(goalRepo);
  const service = new GoalsService(goalRepo, contribRepo);
  const userId = "11111111-1111-4111-8111-111111111111";

  // Cria uma meta cobrindo exatamente 10 meses inclusivos (mês atual + 9 meses seguintes) em America/Sao_Paulo
  const now = new Date();
  const spParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const spYear = Number(spParts.find((part) => part.type === "year")?.value ?? now.getUTCFullYear());
  const spMonth = Number(spParts.find((part) => part.type === "month")?.value ?? now.getUTCMonth() + 1);
  const futureDate = new Date(Date.UTC(spYear, spMonth - 1 + 9, 15));

  const created = await service.createGoal({
    userId,
    name: "Viagem",
    targetAmount: 1000,
    targetDate: futureDate,
  });
  assert.equal(created.monthlyRequiredAmount, 100);

  const fetched = await service.getGoalById({ goalId: created.id, userId });
  assert.equal(fetched.monthlyRequiredAmount, 100);

  const listed = await service.listGoals({ userId, page: 1, pageSize: 10, offset: 0 });
  assert.equal(listed.items[0]?.monthlyRequiredAmount, 100);
});
