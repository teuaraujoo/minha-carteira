import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { GroupMember } from "../../domain/entities/group-member.entity.js";
import {
  ContributionKind,
  GroupMemberRole,
  GroupMemberStatus,
  GroupStatus,
} from "../../domain/enums/group.enums.js";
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

interface GroupedKindAmountRow {
  kind: string;
  _sum: { amount: unknown };
}

function roundMoney(value: number): number {
  const normalized = Math.abs(value) < 0.005 ? 0 : value;
  return Number(normalized.toFixed(2));
}

/** Soma contribuições e subtrai estornos (REVERSAL) aplicando arredondamento monetário e piso zero. */
export function computeSignedContributionTotal(rows: readonly GroupedKindAmountRow[]): number {
  let total = 0;
  for (const row of rows) {
    const amount = Number(row._sum.amount ?? 0);
    if (row.kind === ContributionKind.REVERSAL) {
      total -= amount;
    } else {
      total += amount;
    }
  }
  return Math.max(0, roundMoney(total));
}

export class PrismaGroupMemberRepository implements IGroupMemberRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private async computeUserTotalContributed(groupId: string, userId: string): Promise<number> {
    const grouped = await this.prisma.groupContribution.groupBy({
      by: ["kind"],
      where: { groupId, userId },
      _sum: { amount: true },
    });
    return computeSignedContributionTotal(grouped);
  }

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

    const totalContributed = await this.computeUserTotalContributed(input.groupId, input.userId);

    return {
      member: mapMember(row),
      user: row.user,
      totalContributed,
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

    const totalContributed = await this.computeUserTotalContributed(row.groupId, row.userId);

    return {
      member: mapMember(row),
      user: row.user,
      totalContributed,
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
        by: ["userId", "kind"],
        where: { groupId },
        _sum: { amount: true },
      }),
    ]);

    const rowsByUserId = new Map<string, GroupedKindAmountRow[]>();
    for (const item of totals) {
      const list = rowsByUserId.get(item.userId) ?? [];
      list.push({ kind: item.kind, _sum: item._sum });
      rowsByUserId.set(item.userId, list);
    }

    return members.map((row) => ({
      member: mapMember(row),
      user: row.user,
      totalContributed: computeSignedContributionTotal(rowsByUserId.get(row.userId) ?? []),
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
          icon: row.group.icon ?? null,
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

  async allowsGroupInvites(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: "ACTIVE" },
      select: { allowGroupInvites: true },
    });
    return user?.allowGroupInvites ?? false;
  }
}
