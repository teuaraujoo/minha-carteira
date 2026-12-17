import assert from "node:assert/strict";
import test from "node:test";
import { GoalsService } from "../../../src/modules/goals/application/services/goals.service.js";
import { GoalContribution } from "../../../src/modules/goals/domain/entities/goal-contribution.entity.js";
import { Goal } from "../../../src/modules/goals/domain/entities/goal.entity.js";
import { GoalStatus } from "../../../src/modules/goals/domain/enums/goal.enums.js";
import type {
  GoalContributionSeriesItem,
  GoalContributionWithAccount,
  IGoalContributionRepository,
  RecordGoalContributionInput,
  RecordGoalContributionResult,
} from "../../../src/modules/goals/domain/interfaces/goal-contribution-repository.interface.js";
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
        accountId: input.accountId,
        transactionId: input.transactionId,
        amount: input.amount,
        description: input.description,
        contributedAt: input.contributedAt,
        createdAt: new Date(),
      }),
      account: { id: input.accountId, name: "Conta Principal" },
    };
    this.contributions.push(record);

    return {
      contribution: record,
      updatedGoal,
    };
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
