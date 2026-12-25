import assert from "node:assert/strict";
import test from "node:test";
import { FriendshipsService } from "../../../src/modules/friendships/application/services/friendships.service.js";
import { GroupsService } from "../../../src/modules/groups/application/services/groups.service.js";
import { Group } from "../../../src/modules/groups/domain/entities/group.entity.js";
import { GroupMember } from "../../../src/modules/groups/domain/entities/group-member.entity.js";
import { GroupContribution } from "../../../src/modules/groups/domain/entities/group-contribution.entity.js";
import { GroupMemberRole, GroupMemberStatus, GroupStatus } from "../../../src/modules/groups/domain/enums/group.enums.js";
import type {
  CreateGroupFromGoalInput,
  CreateGroupInput,
  GroupListRecord,
  IGroupRepository,
  UpdateGroupInput,
} from "../../../src/modules/groups/domain/interfaces/group-repository.interface.js";
import type {
  GroupMemberWithUser,
  IGroupMemberRepository,
  PendingGroupInviteRecord,
  UpsertGroupMemberInput,
} from "../../../src/modules/groups/domain/interfaces/group-member-repository.interface.js";
import type {
  GroupContributionSeriesItem,
  GroupContributionWithDetails,
  IGroupContributionRepository,
  RecordGroupContributionInput,
  RecordGroupContributionResult,
} from "../../../src/modules/groups/domain/interfaces/group-contribution-repository.interface.js";

class StubFriendshipsService {
  friends = new Set<string>();
  async areFriends(a: string, b: string): Promise<boolean> {
    return this.friends.has(`${a}:${b}`) || this.friends.has(`${b}:${a}`);
  }
}

class InMemoryGroupStore implements IGroupRepository {
  groups = new Map<string, Group>();
  members = new Map<string, GroupMember>();
  contributions: GroupContribution[] = [];
  activeAccounts = new Map<string, { id: string; userId: string; name: string }>();

  async create(input: CreateGroupInput): Promise<GroupListRecord> {
    const now = new Date();
    const group = new Group({
      id: input.id,
      ownerId: input.ownerId,
      name: input.name,
      description: input.description,
      icon: input.icon,
      goal: input.goal,
      amount: 0,
      targetDate: input.targetDate,
      status: GroupStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
    });
    this.groups.set(group.id, group);
    this.members.set(
      input.ownerMemberId,
      new GroupMember({
        id: input.ownerMemberId,
        groupId: group.id,
        userId: input.ownerId,
        invitedById: null,
        role: GroupMemberRole.OWNER,
        status: GroupMemberStatus.ACCEPTED,
        enteredAt: now,
        leftAt: null,
        createdAt: now,
        updatedAt: now,
      }),
    );
    return { group, totalIntegrants: 1, currentUserRole: GroupMemberRole.OWNER };
  }

  async createFromGoal(input: CreateGroupFromGoalInput): Promise<GroupListRecord> {
    return this.create({
      id: input.groupId,
      ownerId: input.ownerId,
      ownerMemberId: input.ownerMemberId,
      name: input.name ?? "Grupo convertido",
      description: input.description ?? null,
      icon: input.icon ?? null,
      goal: input.goal ?? null,
      targetDate: input.targetDate ?? null,
      inviteeMembers: input.inviteeMembers,
    });
  }

  async findById(id: string): Promise<Group | null> {
    return this.groups.get(id) ?? null;
  }

  async findByIdWithCount(id: string, userId: string): Promise<GroupListRecord | null> {
    const group = this.groups.get(id);
    if (!group) return null;
    const accepted = Array.from(this.members.values()).filter(
      (m) => m.groupId === id && m.status === GroupMemberStatus.ACCEPTED,
    );
    const current = accepted.find((m) => m.userId === userId);
    if (!current) return null;
    return { group, totalIntegrants: accepted.length, currentUserRole: current.role };
  }

  async listByMemberUser(): Promise<{ items: GroupListRecord[]; total: number }> {
    return { items: [], total: 0 };
  }

  async update(input: UpdateGroupInput): Promise<Group> {
    const g = this.groups.get(input.id)!;
    const updated = new Group({ ...g, ...input, updatedAt: new Date() });
    this.groups.set(updated.id, updated);
    return updated;
  }

  async findByGroupAndUser(groupId: string, userId: string): Promise<GroupMember | null> {
    return Array.from(this.members.values()).find((m) => m.groupId === groupId && m.userId === userId) ?? null;
  }

  async findByIdMember(memberId: string): Promise<GroupMember | null> {
    return this.members.get(memberId) ?? null;
  }

  async upsertInvite(input: UpsertGroupMemberInput): Promise<GroupMemberWithUser> {
    const now = new Date();
    const member = new GroupMember({
      id: input.id,
      groupId: input.groupId,
      userId: input.userId,
      invitedById: input.invitedById,
      role: input.role,
      status: input.status,
      enteredAt: null,
      leftAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.members.set(member.id, member);
    return { member, user: { id: input.userId, name: "User", username: "user" }, totalContributed: 0 };
  }

  async updateStatus(params: {
    id: string;
    status: GroupMemberStatus;
    enteredAt?: Date | null;
    leftAt?: Date | null;
  }): Promise<GroupMemberWithUser> {
    const existing = this.members.get(params.id)!;
    const updated = new GroupMember({
      ...existing,
      status: params.status,
      enteredAt: params.enteredAt !== undefined ? params.enteredAt : existing.enteredAt,
      leftAt: params.leftAt !== undefined ? params.leftAt : existing.leftAt,
      updatedAt: new Date(),
    });
    this.members.set(updated.id, updated);
    return { member: updated, user: { id: updated.userId, name: "User", username: "user" }, totalContributed: 0 };
  }

  async listMembersByGroup(): Promise<GroupMemberWithUser[]> {
    return [];
  }

  async listPendingInvitesByUser(): Promise<{ items: PendingGroupInviteRecord[]; total: number }> {
    return { items: [], total: 0 };
  }

  async userExistsAndActive(): Promise<boolean> {
    return true;
  }

  readonly allowGroupInvitesMap = new Map<string, boolean>();

  async allowsGroupInvites(userId: string): Promise<boolean> {
    return this.allowGroupInvitesMap.get(userId) ?? true;
  }

  async findActiveAccountForUser(accountId: string, userId: string): Promise<{ id: string; name: string } | null> {
    const acc = this.activeAccounts.get(accountId);
    if (!acc || acc.userId !== userId) return null;
    return { id: acc.id, name: acc.name };
  }

  async recordContributionWithTransaction(input: RecordGroupContributionInput): Promise<RecordGroupContributionResult> {
    const group = this.groups.get(input.groupId)!;
    const nextAmount = group.amount + input.amount;
    this.groups.set(group.id, new Group({ ...group, amount: nextAmount, updatedAt: new Date() }));
    const contribution = new GroupContribution({
      id: input.contributionId,
      groupId: input.groupId,
      userId: input.userId,
      accountId: input.accountId,
      transactionId: input.transactionId,
      amount: input.amount,
      description: input.description,
      contributedAt: input.contributedAt,
      createdAt: new Date(),
    });
    this.contributions.push(contribution);
    return {
      contribution: {
        contribution,
        user: { id: input.userId, name: "User", username: "user" },
        account: { id: input.accountId, name: "Conta" },
      },
      updatedGroupAmount: nextAmount,
    };
  }

  async listContributionsByGroup(_params: {
    groupId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GroupContributionWithDetails[]; total: number }> {
    return { items: [], total: 0 };
  }

  async getSeriesByGroup(): Promise<GroupContributionSeriesItem[]> {
    return [];
  }
}

test("bloqueia convite para grupo quando não há amizade aceita e permite contribuição quando membro", async () => {
  const store = new InMemoryGroupStore();
  // Ajusta método findById para distinguir interface de member
  const memberRepo: IGroupMemberRepository = {
    findByGroupAndUser: (g, u) => store.findByGroupAndUser(g, u),
    findById: (id) => store.findByIdMember(id),
    upsertInvite: (i) => store.upsertInvite(i),
    updateStatus: (p) => store.updateStatus(p),
    listByGroup: () => store.listMembersByGroup(),
    listPendingInvitesByUser: () => store.listPendingInvitesByUser(),
    userExistsAndActive: () => store.userExistsAndActive(),
    allowsGroupInvites: (userId) => store.allowsGroupInvites(userId),
  };

  const contributionRepo: IGroupContributionRepository = {
    findActiveAccountForUser: (a, u) => store.findActiveAccountForUser(a, u),
    recordContributionWithTransaction: (i) => store.recordContributionWithTransaction(i),
    listByGroup: (p) => store.listContributionsByGroup(p),
    getSeriesByGroup: () => store.getSeriesByGroup(),
  };

  const friendships = new StubFriendshipsService();
  const service = new GroupsService(store, memberRepo, contributionRepo, friendships as unknown as FriendshipsService);

  const created = await service.createGroup({ ownerId: "u1", name: "Viagem", goal: 1000 });
  assert.equal(created.totalIntegrants, 1);

  await assert.rejects(
    () => service.inviteFriend({ groupId: created.id, inviterId: "u1", userId: "u2" }),
    /amizade aceita/,
  );

  friendships.friends.add("u1:u2");
  const invited = await service.inviteFriend({ groupId: created.id, inviterId: "u1", userId: "u2" });
  assert.equal(invited.status, GroupMemberStatus.PENDING);

  await service.acceptInvite({ groupId: created.id, userId: "u2" });
  store.activeAccounts.set("acc-1", { id: "acc-1", userId: "u2", name: "Nubank" });

  const contributed = await service.contribute({
    groupId: created.id,
    userId: "u2",
    accountId: "acc-1",
    amount: 250,
  });
  assert.equal(contributed.groupAmount, 250);
  assert.ok(contributed.contribution.transactionId);
});

test("impede saída do criador, permite remoção de membro pelo criador e bloqueia edição/contribuição em grupo encerrado", async () => {
  const store = new InMemoryGroupStore();
  const memberRepo: IGroupMemberRepository = {
    findByGroupAndUser: (g, u) => store.findByGroupAndUser(g, u),
    findById: (id) => store.findByIdMember(id),
    upsertInvite: (i) => store.upsertInvite(i),
    updateStatus: (p) => store.updateStatus(p),
    listByGroup: () => store.listMembersByGroup(),
    listPendingInvitesByUser: () => store.listPendingInvitesByUser(),
    userExistsAndActive: () => store.userExistsAndActive(),
    allowsGroupInvites: (userId) => store.allowsGroupInvites(userId),
  };
  const contributionRepo: IGroupContributionRepository = {
    findActiveAccountForUser: (a, u) => store.findActiveAccountForUser(a, u),
    recordContributionWithTransaction: (i) => store.recordContributionWithTransaction(i),
    listByGroup: (p) => store.listContributionsByGroup(p),
    getSeriesByGroup: () => store.getSeriesByGroup(),
  };

  const friendships = new StubFriendshipsService();
  friendships.friends.add("u1:u2");
  const service = new GroupsService(store, memberRepo, contributionRepo, friendships as unknown as FriendshipsService);

  const created = await service.createGroup({ ownerId: "u1", name: "Reserva", goal: 500 });
  await assert.rejects(() => service.leaveGroup({ groupId: created.id, userId: "u1" }), /criador do grupo/);

  const invited = await service.inviteFriend({ groupId: created.id, inviterId: "u1", userId: "u2" });
  await service.acceptInvite({ groupId: created.id, userId: "u2" });
  await service.removeMember({ groupId: created.id, ownerId: "u1", memberId: invited.id });
  const afterRemove = await store.findByGroupAndUser(created.id, "u2");
  assert.equal(afterRemove?.status, GroupMemberStatus.REMOVED);

  await service.updateGroup({ groupId: created.id, userId: "u1", status: GroupStatus.COMPLETED });
  await assert.rejects(
    () => service.updateGroup({ groupId: created.id, userId: "u1", status: GroupStatus.ACTIVE }),
    /concluído ou encerrado/,
  );

  store.activeAccounts.set("acc-1", { id: "acc-1", userId: "u1", name: "Nubank" });
  await assert.rejects(
    () => service.contribute({ groupId: created.id, userId: "u1", accountId: "acc-1", amount: 50 }),
    /grupos ativos/,
  );
});

test("bloqueia convites para grupo na criação e por amigo quando usuário desativa preferência", async () => {
  const store = new InMemoryGroupStore();
  store.allowGroupInvitesMap.set("u2", false);
  const memberRepo: IGroupMemberRepository = {
    findByGroupAndUser: (g, u) => store.findByGroupAndUser(g, u),
    findById: (id) => store.findByIdMember(id),
    upsertInvite: (i) => store.upsertInvite(i),
    updateStatus: (p) => store.updateStatus(p),
    listByGroup: () => store.listMembersByGroup(),
    listPendingInvitesByUser: () => store.listPendingInvitesByUser(),
    userExistsAndActive: () => store.userExistsAndActive(),
    allowsGroupInvites: (userId) => store.allowsGroupInvites(userId),
  };
  const contributionRepo: IGroupContributionRepository = {
    findActiveAccountForUser: (a, u) => store.findActiveAccountForUser(a, u),
    recordContributionWithTransaction: (i) => store.recordContributionWithTransaction(i),
    listByGroup: (p) => store.listContributionsByGroup(p),
    getSeriesByGroup: () => store.getSeriesByGroup(),
  };
  const friendships = new StubFriendshipsService();
  friendships.friends.add("u1:u2");
  const service = new GroupsService(store, memberRepo, contributionRepo, friendships as unknown as FriendshipsService);

  await assert.rejects(
    () => service.createGroup({ ownerId: "u1", name: "Viagem", inviteeIds: ["u2"] }),
    /não estão aceitando convites para grupos/,
  );

  const created = await service.createGroup({ ownerId: "u1", name: "Viagem" });
  await assert.rejects(
    () => service.inviteFriend({ groupId: created.id, inviterId: "u1", userId: "u2" }),
    /não está aceitando convites para grupos/,
  );
});
