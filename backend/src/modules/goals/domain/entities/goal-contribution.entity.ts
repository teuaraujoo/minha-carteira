export interface GoalContributionProps {
  id: string;
  goalId: string;
  userId: string;
  accountId: string;
  transactionId: string;
  amount: number;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}

export class GoalContribution {
  readonly id: string;
  readonly goalId: string;
  readonly userId: string;
  readonly accountId: string;
  readonly transactionId: string;
  readonly amount: number;
  readonly description: string | null;
  readonly contributedAt: Date;
  readonly createdAt: Date;

  constructor(props: GoalContributionProps) {
    this.id = props.id;
    this.goalId = props.goalId;
    this.userId = props.userId;
    this.accountId = props.accountId;
    this.transactionId = props.transactionId;
    this.amount = props.amount;
    this.description = props.description;
    this.contributedAt = props.contributedAt;
    this.createdAt = props.createdAt;
  }
}
