"use client";

import { apiRequest } from "@/services/api-client";
import type { PaginationMetaDto } from "@/services/friendships.service";

export type GroupStatus = "ACTIVE" | "COMPLETED" | "CANCELLED";
export type GroupMemberRole = "OWNER" | "MEMBER";
export type GroupMemberStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "LEFT" | "REMOVED";
export type ContributionKind = "CONTRIBUTION" | "REVERSAL";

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

export interface CreateGroupPayload {
  name: string;
  description?: string | null;
  icon?: string | null;
  goal?: number | null;
  targetDate?: string | null;
  inviteeIds?: string[];
}

export interface CreateGroupFromGoalPayload {
  goalId: string;
  name?: string;
  description?: string | null;
  icon?: string | null;
  goal?: number | null;
  targetDate?: string | null;
  inviteeIds?: string[];
}

export interface UpdateGroupPayload {
  name?: string;
  description?: string | null;
  icon?: string | null;
  goal?: number | null;
  targetDate?: string | null;
  status?: GroupStatus;
}

export interface CreateContributionPayload {
  accountId: string;
  amount: number;
  description?: string | null;
  contributedAt?: string;
}

export const groupsService = {
  async listGroups(status?: GroupStatus, page = 1, pageSize = 20): Promise<{ items: GroupSummaryDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<GroupSummaryDto[], PaginationMetaDto>("/api/v1/groups", {
      query: { ...(status ? { status } : {}), page, pageSize },
    });
    return { items: data, meta };
  },

  async listPendingInvites(page = 1, pageSize = 20): Promise<{ items: PendingGroupInviteDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<PendingGroupInviteDto[], PaginationMetaDto>("/api/v1/groups/invites", {
      query: { page, pageSize },
    });
    return { items: data, meta };
  },

  async getGroupById(groupId: string): Promise<GroupDetailDto> {
    const { data } = await apiRequest<GroupDetailDto>(
      `/api/v1/groups/${encodeURIComponent(groupId)}`,
    );
    return data;
  },

  async createGroup(payload: CreateGroupPayload): Promise<GroupSummaryDto> {
    const { data } = await apiRequest<GroupSummaryDto>("/api/v1/groups", {
      method: "POST",
      body: payload,
    });
    return data;
  },

  async createGroupFromGoal(payload: CreateGroupFromGoalPayload): Promise<GroupSummaryDto> {
    const { data } = await apiRequest<GroupSummaryDto>("/api/v1/groups/from-goal", {
      method: "POST",
      body: payload,
    });
    return data;
  },

  async updateGroup(groupId: string, payload: UpdateGroupPayload): Promise<GroupSummaryDto> {
    const { data } = await apiRequest<GroupSummaryDto>(
      `/api/v1/groups/${encodeURIComponent(groupId)}`,
      {
        method: "PATCH",
        body: payload,
      },
    );
    return data;
  },

  async inviteFriend(groupId: string, userId: string): Promise<GroupMemberDto> {
    const { data } = await apiRequest<GroupMemberDto>(
      `/api/v1/groups/${encodeURIComponent(groupId)}/invites`,
      {
        method: "POST",
        body: { userId },
      },
    );
    return data;
  },

  async acceptInvite(groupId: string): Promise<GroupMemberDto> {
    const { data } = await apiRequest<GroupMemberDto>(
      `/api/v1/groups/${encodeURIComponent(groupId)}/invites/accept`,
      {
        method: "PATCH",
      },
    );
    return data;
  },

  async declineInvite(groupId: string): Promise<GroupMemberDto> {
    const { data } = await apiRequest<GroupMemberDto>(
      `/api/v1/groups/${encodeURIComponent(groupId)}/invites/decline`,
      {
        method: "PATCH",
      },
    );
    return data;
  },

  async leaveGroup(groupId: string): Promise<void> {
    await apiRequest<void>(`/api/v1/groups/${encodeURIComponent(groupId)}/leave`, {
      method: "PATCH",
    });
  },

  async removeMember(groupId: string, memberId: string): Promise<void> {
    await apiRequest<void>(
      `/api/v1/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`,
      {
        method: "DELETE",
      },
    );
  },

  async contribute(groupId: string, payload: CreateContributionPayload): Promise<{ contribution: GroupContributionDto; groupAmount: number }> {
    const { data } = await apiRequest<{ contribution: GroupContributionDto; groupAmount: number }>(
      `/api/v1/groups/${encodeURIComponent(groupId)}/contributions`,
      {
        method: "POST",
        body: payload,
      },
    );
    return data;
  },

  async listContributions(groupId: string, page = 1, pageSize = 20): Promise<{ data: GroupContributionsResponseDto; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<GroupContributionsResponseDto, PaginationMetaDto>(
      `/api/v1/groups/${encodeURIComponent(groupId)}/contributions`,
      { query: { page, pageSize } },
    );
    return { data, meta };
  },
};
