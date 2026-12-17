import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { GroupMember } from "../../domain/entities/group-member.entity.js";
import { GroupMemberRole, GroupMemberStatus, GroupStatus } from "../../domain/enums/group.enums.js";
import type {
  GroupMemberWithUser,
  IGroupMemberRepository,
  PendingGroupInviteRecord,
  UpsertGroupMemberInput,
} from "../../domain/interfaces/group-member-repository.interface.js";

function mapMember(row: {
  id: string;
  groupId: string;
  userId: string;
  invitedById: string | null;
  role: string;
  status: string;
  enteredAt: Date | null;
  leftAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): GroupMember {
  return new GroupMember({
    id: row.id,
    groupId: row.groupId,
    userId: row.userId,
    invitedById: row.invitedById,
    role: row.role as GroupMemberRole,
    status: row.status as GroupMemberStatus,
    enteredAt: row.enteredAt,
    leftAt: row.leftAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class PrismaGroupMemberRepository implements IGroupMemberRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByGroupAndUser(groupId: string, userId: string): Promise<GroupMember | null> {
    const row = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    return row ? mapMember(row) : null;
  }

  async findById(memberId: string): Promise<GroupMember | null> {
    const row = await this.prisma.groupMember.findUnique({ where: { id: memberId } });
    return row ? mapMember(row) : null;
  }

  async upsertInvite(input: UpsertGroupMemberInput): Promise<GroupMemberWithUser> {
    const row = await this.prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: input.groupId, userId: input.userId } },
      update: {
        invitedById: input.invitedById,
        role: input.role,
        status: input.status,
        leftAt: null,
      },
      create: {
        id: input.id,
        groupId: input.groupId,
        userId: input.userId,
        invitedById: input.invitedById,
        role: input.role,
        status: input.status,
      },
      include: {
        user: { select: { id: true, name: true, username: true } },
      },
    });

    const totalAgg = await this.prisma.groupContribution.aggregate({
      where: { groupId: input.groupId, userId: input.userId },
      _sum: { amount: true },
    });

    return {
      member: mapMember(row),
      user: row.user,
      totalContributed: Number(totalAgg._sum.amount ?? 0),
    };
  }

  async updateStatus(params: {
    id: string;
    status: GroupMemberStatus;
    enteredAt?: Date | null;
    leftAt?: Date | null;
  }): Promise<GroupMemberWithUser> {
    const row = await this.prisma.groupMember.update({
      where: { id: params.id },
      data: {
        status: params.status,
        ...(params.enteredAt !== undefined ? { enteredAt: params.enteredAt } : {}),
        ...(params.leftAt !== undefined ? { leftAt: params.leftAt } : {}),
      },
      include: {
        user: { select: { id: true, name: true, username: true } },
      },
    });

    const totalAgg = await this.prisma.groupContribution.aggregate({
      where: { groupId: row.groupId, userId: row.userId },
      _sum: { amount: true },
    });

    return {
      member: mapMember(row),
      user: row.user,
      totalContributed: Number(totalAgg._sum.amount ?? 0),
    };
  }

  async listByGroup(groupId: string): Promise<GroupMemberWithUser[]> {
    const [members, totals] = await Promise.all([
      this.prisma.groupMember.findMany({
        where: {
          groupId,
          status: { in: [GroupMemberStatus.ACCEPTED, GroupMemberStatus.PENDING] },
        },
        include: {
          user: { select: { id: true, name: true, username: true } },
        },
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      }),
      this.prisma.groupContribution.groupBy({
        by: ["userId"],
        where: { groupId },
        _sum: { amount: true },
      }),
    ]);

    const totalByUserId = new Map<string, number>();
    for (const item of totals) {
      totalByUserId.set(item.userId, Number(item._sum.amount ?? 0));
    }

    return members.map((row) => ({
      member: mapMember(row),
      user: row.user,
      totalContributed: totalByUserId.get(row.userId) ?? 0,
    }));
  }

  async listPendingInvitesByUser(params: {
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: PendingGroupInviteRecord[]; total: number }> {
    const where = {
      userId: params.userId,
      status: GroupMemberStatus.PENDING,
      group: { status: GroupStatus.ACTIVE },
    };

    const [rows, total] = await Promise.all([
      this.prisma.groupMember.findMany({
        where,
        include: {
          group: {
            include: {
              members: {
                where: { status: GroupMemberStatus.ACCEPTED },
                select: { id: true },
              },
            },
          },
          invitedBy: { select: { id: true, name: true, username: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: params.offset,
        take: params.limit,
      }),
      this.prisma.groupMember.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        member: mapMember(row),
        group: {
          id: row.group.id,
          name: row.group.name,
          description: row.group.description,
          goal: row.group.goal !== null ? Number(row.group.goal) : null,
          amount: Number(row.group.amount),
          targetDate: row.group.targetDate,
          status: row.group.status as GroupStatus,
          totalIntegrants: row.group.members.length,
        },
        invitedBy: row.invitedBy,
      })),
      total,
    };
  }

  async userExistsAndActive(userId: string): Promise<boolean> {
    const count = await this.prisma.user.count({
      where: { id: userId, status: "ACTIVE" },
    });
    return count > 0;
  }
}
