import type { GoalStatus } from "../enums/goal.enums.js";

export interface GoalProps {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  targetAmount: number | null;
  currentAmount: number;
  targetDate: Date | null;
  status: GoalStatus;
  completedAt: Date | null;
  convertedGroupId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Goal {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly description: string | null;
  readonly color: string | null;
  readonly icon: string | null;
  readonly targetAmount: number | null;
  readonly currentAmount: number;
  readonly targetDate: Date | null;
  readonly status: GoalStatus;
  readonly completedAt: Date | null;
  readonly convertedGroupId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: GoalProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.name = props.name;
    this.description = props.description;
    this.color = props.color;
    this.icon = props.icon;
    this.targetAmount = props.targetAmount;
    this.currentAmount = props.currentAmount;
    this.targetDate = props.targetDate;
    this.status = props.status;
    this.completedAt = props.completedAt;
    this.convertedGroupId = props.convertedGroupId ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  /**
   * Retorna o percentual de progresso (0 a 100) ou null quando não há valor-alvo.
   */
  getProgressPercentage(): number | null {
    if (this.targetAmount === null || this.targetAmount <= 0) {
      return null;
    }
    return Math.min(100, Math.round((this.currentAmount / this.targetAmount) * 10000) / 100);
  }

  /**
   * Retorna o valor restante para atingir o objetivo ou null quando não há valor-alvo.
   */
  getRemainingAmount(): number | null {
    if (this.targetAmount === null) {
      return null;
    }
    return Math.max(0, Math.round((this.targetAmount - this.currentAmount) * 100) / 100);
  }
}
