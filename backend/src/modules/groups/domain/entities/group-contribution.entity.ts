import { ContributionKind } from "../enums/group.enums.js";

export interface GroupContributionProps {
  id: string;
  groupId: string;
  userId: string;
  accountId: string | null;
  kind?: ContributionKind;
  transactionId: string | null;
  reversedContributionId?: string | null;
  amount: number;
  description: string | null;
  contributedAt: Date;
  createdAt: Date;
}

export class GroupContribution {
  readonly id: string;
  readonly groupId: string;
  readonly userId: string;
  readonly accountId: string | null;
  readonly kind: ContributionKind;
  readonly transactionId: string | null;
  readonly reversedContributionId: string | null;
  readonly amount: number;
  readonly description: string | null;
  readonly contributedAt: Date;
  readonly createdAt: Date;

  constructor(props: GroupContributionProps) {
    this.id = props.id;
    this.groupId = props.groupId;
    this.userId = props.userId;
    this.accountId = props.accountId;
    this.kind = props.kind ?? ContributionKind.CONTRIBUTION;
    this.transactionId = props.transactionId;
    this.reversedContributionId = props.reversedContributionId ?? null;
    this.amount = props.amount;
    this.description = props.description;
    this.contributedAt = props.contributedAt;
    this.createdAt = props.createdAt;
  }
}
