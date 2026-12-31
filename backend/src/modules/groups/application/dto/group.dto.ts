import type {
  ContributionKind,
  GroupMemberRole,
  GroupMemberStatus,
  GroupStatus,
} from "../../domain/enums/group.enums.js";

export interface GroupSummaryDto {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  icon: string | null;
  goal: number | null;
  amount: number;
  progressPercentage: number | null;
  remainingAmount: number | null;
  targetDate: string | null;
  status: GroupStatus;
  totalIntegrants: number;
  currentUserRole: GroupMemberRole;
  createdAt: string;
  updatedAt: string;
}

export interface GroupMemberDto {
  id: string;
  groupId: string;
  userId: string;
  name: string;
  username: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  totalContributed: number;
  enteredAt: string | null;
  leftAt: string | null;
  createdAt: string;
}

export interface GroupDetailDto extends GroupSummaryDto {
  members: GroupMemberDto[];
}

export interface PendingGroupInviteDto {
  memberId: string;
  groupId: string;
  groupName: string;
  groupDescription: string | null;
  groupIcon: string | null;
  goal: number | null;
  amount: number;
  targetDate: string | null;
  status: GroupStatus;
  totalIntegrants: number;
  invitedBy: {
    id: string;
    name: string;
    username: string;
  } | null;
  createdAt: string;
}

export interface GroupContributionDto {
  id: string;
  groupId: string;
  userId: string;
  userName: string;
  userUsername: string;
  accountId: string | null;
  accountName: string | null;
  kind: ContributionKind;
  transactionId: string | null;
  amount: number;
  description: string | null;
  contributedAt: string;
  createdAt: string;
}

export interface GroupContributionsResponseDto {
  items: GroupContributionDto[];
  series: Array<{
    date: string;
    totalAmount: number;
    cumulativeAmount: number;
  }>;
}
