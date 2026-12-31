import type { GroupContribution } from "../entities/group-contribution.entity.js";

export interface GroupContributionWithDetails {
  contribution: GroupContribution;
  user: {
    id: string;
    name: string;
    username: string;
  };
  account: {
    id: string;
    name: string;
  } | null;
}

export interface GroupContributionSeriesItem {
  date: string;
  totalAmount: number;
  cumulativeAmount: number;
}

export interface RecordGroupContributionInput {
  contributionId: string;
  transactionId: string;
  groupId: string;
  userId: string;
  accountId: string;
  amount: number;
  description: string | null;
  transactionDescription: string;
  contributedAt: Date;
}

export interface RecordGroupContributionResult {
  contribution: GroupContributionWithDetails;
  updatedGroupAmount: number;
}

export interface IGroupContributionRepository {
  findActiveAccountForUser(accountId: string, userId: string): Promise<{ id: string; name: string } | null>;
  recordContributionWithTransaction(input: RecordGroupContributionInput): Promise<RecordGroupContributionResult>;
  listByGroup(params: {
    groupId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GroupContributionWithDetails[]; total: number }>;
  getSeriesByGroup(groupId: string): Promise<GroupContributionSeriesItem[]>;
}
