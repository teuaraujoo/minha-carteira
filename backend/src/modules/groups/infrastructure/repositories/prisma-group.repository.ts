import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { Group } from "../../domain/entities/group.entity.js";
import { GroupMemberRole, GroupMemberStatus, GroupStatus } from "../../domain/enums/group.enums.js";
import type {
  CreateGroupInput,
  GroupListRecord,
  IGroupRepository,
  UpdateGroupInput,
} from "../../domain/interfaces/group-repository.interface.js";

function mapGroup(row: {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  goal: { toNumber?: () => number } | number | string | null;
  amount: { toNumber?: () => number } | number | string;
  targetDate: Date | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): Group {
  return new Group({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    description: row.description,
    goal: row.goal !== null ? Number(row.goal) : null,
    amount: Number(row.amount),
    targetDate: row.targetDate,
    status: row.status as GroupStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class PrismaGroupRepository implements IGroupRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateGroupInput): Promise<GroupListRecord> {
    const now = new Date();
    const created = await this.prisma.group.create({
      data: {
        id: input.id,
        ownerId: input.ownerId,
        name: input.name,
        description: input.description,
        goal: input.goal,
        amount: 0,
        targetDate: input.targetDate,
        status: GroupStatus.ACTIVE,
        members: {
          create: [
            {
              id: input.ownerMemberId,
              userId: input.ownerId,
              invitedById: null,
              role: GroupMemberRole.OWNER,
              status: GroupMemberStatus.ACCEPTED,
              enteredAt: now,
            },
            ...input.inviteeMembers.map((invitee) => ({
              id: invitee.id,
              userId: invitee.userId,
              invitedById: input.ownerId,
              role: GroupMemberRole.MEMBER,
              status: GroupMemberStatus.PENDING,
            })),
          ],
        },
      },
    });

    return {
      group: mapGroup(created),
      totalIntegrants: 1,
      currentUserRole: GroupMemberRole.OWNER,
    };
  }

  async findById(id: string): Promise<Group | null> {
    const row = await this.prisma.group.findUnique({ where: { id } });
    return row ? mapGroup(row) : null;
  }

  async findByIdWithCount(id: string, userId: string): Promise<GroupListRecord | null> {
    const row = await this.prisma.group.findFirst({
      where: {
        id,
        members: {
          some: { userId, status: GroupMemberStatus.ACCEPTED },
        },
      },
      include: {
        members: {
          where: { status: GroupMemberStatus.ACCEPTED },
          select: { userId: true, role: true },
        },
      },
    });

    if (!row) {
      return null;
    }

    const currentMember = row.members.find((m) => m.userId === userId);
    return {
      group: mapGroup(row),
      totalIntegrants: row.members.length,
      currentUserRole: (currentMember?.role ?? GroupMemberRole.MEMBER) as GroupMemberRole,
    };
  }

  async listByMemberUser(params: {
    userId: string;
    status?: GroupStatus;
    offset: number;
    limit: number;
  }): Promise<{ items: GroupListRecord[]; total: number }> {
    const where = {
      ...(params.status !== undefined ? { status: params.status } : {}),
      members: {
        some: {
          userId: params.userId,
          status: GroupMemberStatus.ACCEPTED,
        },
      },
    };

    const [rows, total] = await Promise.all([
      this.prisma.group.findMany({
        where,
        include: {
          members: {
            where: { status: GroupMemberStatus.ACCEPTED },
            select: { userId: true, role: true },
          },
        },
        orderBy: { updatedAt: "desc" },
        skip: params.offset,
        take: params.limit,
      }),
      this.prisma.group.count({ where }),
    ]);

    return {
      items: rows.map((row) => {
        const currentMember = row.members.find((m) => m.userId === params.userId);
        return {
          group: mapGroup(row),
          totalIntegrants: row.members.length,
          currentUserRole: (currentMember?.role ?? GroupMemberRole.MEMBER) as GroupMemberRole,
        };
      }),
      total,
    };
  }

  async update(input: UpdateGroupInput): Promise<Group> {
    const row = await this.prisma.group.update({
      where: { id: input.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.goal !== undefined ? { goal: input.goal } : {}),
        ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    return mapGroup(row);
  }
}
