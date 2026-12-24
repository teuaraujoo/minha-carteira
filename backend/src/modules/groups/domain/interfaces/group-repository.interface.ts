import type { Group } from "../entities/group.entity.js";
import type { GroupMemberRole, GroupStatus } from "../enums/group.enums.js";

export interface GroupListRecord {
  group: Group;
  totalIntegrants: number;
  currentUserRole: GroupMemberRole;
}

export interface CreateGroupInput {
  id: string;
  ownerId: string;
  ownerMemberId: string;
  name: string;
  description: string | null;
  icon: string | null;
  goal: number | null;
  targetDate: Date | null;
  inviteeMembers: Array<{ id: string; userId: string }>;
}

export interface CreateGroupFromGoalInput {
  groupId: string;
  ownerId: string;
  ownerMemberId: string;
  goalId: string;
  name?: string;
  description?: string | null;
  icon?: string | null;
  goal?: number | null;
  targetDate?: Date | null;
  inviteeMembers: Array<{ id: string; userId: string }>;
}

export interface UpdateGroupInput {
  id: string;
  name?: string;
  description?: string | null;
  icon?: string | null;
  goal?: number | null;
  targetDate?: Date | null;
  status?: GroupStatus;
}

export interface IGroupRepository {
  create(input: CreateGroupInput): Promise<GroupListRecord>;
  createFromGoal(input: CreateGroupFromGoalInput): Promise<GroupListRecord>;
  findById(id: string): Promise<Group | null>;
  findByIdWithCount(id: string, userId: string): Promise<GroupListRecord | null>;
  listByMemberUser(params: {
    userId: string;
    status?: GroupStatus;
    offset: number;
    limit: number;
  }): Promise<{ items: GroupListRecord[]; total: number }>;
  update(input: UpdateGroupInput): Promise<Group>;
}
