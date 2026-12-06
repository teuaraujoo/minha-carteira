export interface GroupContributionProps {
  id: string;
  groupId: string;
  userId: string;
  accountId: string;
  transactionId: string;
  amount: number;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}

export class GroupContribution {
  readonly id: string;
  readonly groupId: string;
  readonly userId: string;
  readonly accountId: string;
  readonly transactionId: string;
  readonly amount: number;
  readonly description: string | null;
  readonly contributedAt: Date;
  readonly createdAt: Date;

  constructor(props: GroupContributionProps) {
    this.id = props.id;
    this.groupId = props.groupId;
    this.userId = props.userId;
    this.accountId = props.accountId;
    this.transactionId = props.transactionId;
    this.amount = props.amount;
    this.description = props.description;
    this.contributedAt = props.contributedAt;
    this.createdAt = props.createdAt;
  }
}
