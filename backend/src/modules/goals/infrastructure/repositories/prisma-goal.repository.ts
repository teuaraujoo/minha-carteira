import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { Goal } from "../../domain/entities/goal.entity.js";
import type { GoalStatus } from "../../domain/enums/goal.enums.js";
import type {
  CreateGoalInput,
  IGoalRepository,
  UpdateGoalInput,
} from "../../domain/interfaces/goal-repository.interface.js";

export function mapGoalRow(row: {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  targetAmount: { toNumber?: () => number } | number | string | null;
  currentAmount: { toNumber?: () => number } | number | string;
  targetDate: Date | null;
  status: string;
  completedAt: Date | null;
  convertedGroupId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Goal {
  return new Goal({
    id: row.id,
    userId: row.userId,
    name: row.name,
    description: row.description,
    color: row.color,
    icon: row.icon,
    targetAmount: row.targetAmount !== null ? Number(row.targetAmount) : null,
    currentAmount: Number(row.currentAmount),
    targetDate: row.targetDate,
    status: row.status as GoalStatus,
    completedAt: row.completedAt,
    convertedGroupId: row.convertedGroupId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class PrismaGoalRepository implements IGoalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateGoalInput): Promise<Goal> {
    const row = await this.prisma.goal.create({
      data: {
        id: input.id,
        userId: input.userId,
        name: input.name,
        description: input.description,
        color: input.color,
        icon: input.icon,
        targetAmount: input.targetAmount,
        currentAmount: 0,
        targetDate: input.targetDate,
      },
    });
    return mapGoalRow(row);
  }

  async findByIdAndUser(id: string, userId: string): Promise<Goal | null> {
    const row = await this.prisma.goal.findFirst({
      where: { id, userId },
    });
    return row ? mapGoalRow(row) : null;
  }

  async listByUser(params: {
    userId: string;
    status?: GoalStatus;
    offset: number;
    limit: number;
  }): Promise<{ items: Goal[]; total: number }> {
    const where = {
      userId: params.userId,
      ...(params.status !== undefined ? { status: params.status } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.goal.findMany({
        where,
        orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
        skip: params.offset,
        take: params.limit,
      }),
      this.prisma.goal.count({ where }),
    ]);

    return {
      items: rows.map(mapGoalRow),
      total,
    };
  }

  async update(input: UpdateGoalInput): Promise<Goal> {
    const row = await this.prisma.goal.update({
      where: { id: input.id, userId: input.userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.targetAmount !== undefined ? { targetAmount: input.targetAmount } : {}),
        ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.completedAt !== undefined ? { completedAt: input.completedAt } : {}),
      },
    });
    return mapGoalRow(row);
  }

  async deleteByIdAndUser(id: string, userId: string): Promise<boolean> {
    const deleted = await this.prisma.goal.deleteMany({
      where: { id, userId },
    });
    return deleted.count > 0;
  }
}
