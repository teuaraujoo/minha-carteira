import type { GroupMember } from "../entities/group-member.entity.js";
import type { GroupMemberRole, GroupMemberStatus, GroupStatus } from "../enums/group.enums.js";

export interface GroupMemberWithUser {
  member: GroupMember;
  user: {
    id: string;
    name: string;
    username: string;
  };
  totalContributed: number;
}

export interface PendingGroupInviteRecord {
  member: GroupMember;
  group: {
    id: string;
    name: string;
    description: string | null;
    icon: string | null;
    goal: number | null;
    amount: number;
    targetDate: Date | null;
    status: GroupStatus;
    totalIntegrants: number;
  };
  invitedBy: {
    id: string;
    name: string;
    username: string;
  } | null;
}

export interface UpsertGroupMemberInput {
  id: string;
  groupId: string;
  userId: string;
  invitedById: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
}

export interface IGroupMemberRepository {
  findByGroupAndUser(groupId: string, userId: string): Promise<GroupMember | null>;
  findById(memberId: string): Promise<GroupMember | null>;
  upsertInvite(input: UpsertGroupMemberInput): Promise<GroupMemberWithUser>;
  updateStatus(params: {
    id: string;
    status: GroupMemberStatus;
    enteredAt?: Date | null;
    leftAt?: Date | null;
  }): Promise<GroupMemberWithUser>;
  listByGroup(groupId: string): Promise<GroupMemberWithUser[]>;
  listPendingInvitesByUser(params: {
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: PendingGroupInviteRecord[]; total: number }>;
  userExistsAndActive(userId: string): Promise<boolean>;
  allowsGroupInvites(userId: string): Promise<boolean>;
}
