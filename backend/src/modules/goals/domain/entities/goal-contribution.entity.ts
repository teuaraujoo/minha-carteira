import { ContributionKind, GoalContributionMode } from "../enums/goal.enums.js";

export interface GoalContributionProps {
  id: string;
  goalId: string;
  userId: string;
  mode?: GoalContributionMode;
  accountId: string | null;
  destinationAccountId?: string | null;
  kind?: ContributionKind;
  transactionId: string | null;
  reversedContributionId?: string | null;
  amount: number;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}

export class GoalContribution {
  readonly id: string;
  readonly goalId: string;
  readonly userId: string;
  readonly mode: GoalContributionMode;
  readonly accountId: string | null;
  readonly destinationAccountId: string | null;
  readonly kind: ContributionKind;
  readonly transactionId: string | null;
  readonly reversedContributionId: string | null;
  readonly amount: number;
  readonly description: string | null;
  readonly contributedAt: Date;
  readonly createdAt: Date;

  constructor(props: GoalContributionProps) {
    this.id = props.id;
    this.goalId = props.goalId;
    this.userId = props.userId;
    this.mode = props.mode ?? GoalContributionMode.EXPENSE;
    this.accountId = props.accountId;
    this.destinationAccountId = props.destinationAccountId ?? null;
    this.kind = props.kind ?? ContributionKind.CONTRIBUTION;
    this.transactionId = props.transactionId;
    this.reversedContributionId = props.reversedContributionId ?? null;
    this.amount = props.amount;
    this.description = props.description;
    this.contributedAt = props.contributedAt;
    this.createdAt = props.createdAt;
  }
}
