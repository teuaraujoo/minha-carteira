import type { GroupStatus } from "../enums/group.enums.js";

export interface GroupProps {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  icon: string | null;
  goal: number | null;
  amount: number;
  targetDate: Date | null;
  status: GroupStatus;
  createdAt: Date;
  updatedAt: Date;
}

export class Group {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly description: string | null;
  readonly icon: string | null;
  readonly goal: number | null;
  readonly amount: number;
  readonly targetDate: Date | null;
  readonly status: GroupStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: GroupProps) {
    this.id = props.id;
    this.ownerId = props.ownerId;
    this.name = props.name;
    this.description = props.description;
    this.icon = props.icon;
    this.goal = props.goal;
    this.amount = props.amount;
    this.targetDate = props.targetDate;
    this.status = props.status;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  getProgressPercentage(): number | null {
    if (this.goal === null || this.goal <= 0) {
      return null;
    }
    return Math.min(100, Math.round((this.amount / this.goal) * 10000) / 100);
  }

  getRemainingAmount(): number | null {
    if (this.goal === null) {
      return null;
    }
    return Math.max(0, Math.round((this.goal - this.amount) * 100) / 100);
  }
}
