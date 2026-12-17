import type { Goal } from "../entities/goal.entity.js";
import type { GoalStatus } from "../enums/goal.enums.js";

export interface CreateGoalInput {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  targetAmount: number | null;
  targetDate: Date | null;
}

export interface UpdateGoalInput {
  id: string;
  userId: string;
  name?: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  targetAmount?: number | null;
  targetDate?: Date | null;
  status?: GoalStatus;
  completedAt?: Date | null;
}

export interface IGoalRepository {
  create(input: CreateGoalInput): Promise<Goal>;
  findByIdAndUser(id: string, userId: string): Promise<Goal | null>;
  listByUser(params: {
    userId: string;
    status?: GoalStatus;
    offset: number;
    limit: number;
  }): Promise<{ items: Goal[]; total: number }>;
  update(input: UpdateGoalInput): Promise<Goal>;
  deleteByIdAndUser(id: string, userId: string): Promise<boolean>;
}
