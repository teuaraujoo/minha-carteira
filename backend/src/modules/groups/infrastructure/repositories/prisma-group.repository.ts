import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { Group } from "../../domain/entities/group.entity.js";
import { GroupMemberRole, GroupMemberStatus, GroupStatus } from "../../domain/enums/group.enums.js";
import type {
  CreateGroupFromGoalInput,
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
  icon?: string | null;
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
    icon: row.icon ?? null,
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
        icon: input.icon,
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

  async createFromGoal(input: CreateGroupFromGoalInput): Promise<GroupListRecord> {
    return this.prisma.$transaction(async (tx) => {
      const goalRow = await tx.goal.findFirst({
        where: {
          id: input.goalId,
          userId: input.ownerId,
        },
      });

      if (!goalRow) {
        throw new AppError({
          status: 404,
          code: ErrorCode.NOT_FOUND,
          message: "Meta não encontrada.",
        });
      }

      if (goalRow.status === "CONVERTED" || goalRow.convertedGroupId !== null) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Esta meta já foi convertida em um grupo.",
        });
      }

      if (goalRow.status === "PAUSED") {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Metas pausadas não podem ser convertidas em grupo. Retome a meta antes de converter.",
        });
      }

      const currentAmount = Number(goalRow.currentAmount);
      const originalTargetAmount =
        goalRow.targetAmount !== null ? Number(goalRow.targetAmount) : null;

      if (goalRow.status === "COMPLETED") {
        if (
          input.goal === undefined ||
          input.goal === null ||
          input.goal <= currentAmount ||
          (originalTargetAmount !== null && input.goal <= originalTargetAmount)
        ) {
          throw new AppError({
            status: 400,
            code: ErrorCode.VALIDATION_ERROR,
            message: "Para converter uma meta já concluída em grupo, informe um valor-alvo maior que o valor acumulado.",
          });
        }
      } else if (
        input.goal !== undefined &&
        input.goal !== null &&
        currentAmount > 0 &&
        input.goal <= currentAmount
      ) {
        throw new AppError({
          status: 400,
          code: ErrorCode.VALIDATION_ERROR,
          message: "O valor-alvo do grupo deve ser maior que o valor já acumulado na meta.",
        });
      }

      const effectiveName = input.name !== undefined ? input.name : goalRow.name;
      const effectiveDescription =
        input.description !== undefined ? input.description : goalRow.description;
      const effectiveIcon =
        input.icon !== undefined ? input.icon : (goalRow.icon ?? null);
      const effectiveGoal = input.goal !== undefined ? input.goal : originalTargetAmount;
      const effectiveTargetDate =
        input.targetDate !== undefined ? input.targetDate : goalRow.targetDate;

      const now = new Date();
      const created = await tx.group.create({
        data: {
          id: input.groupId,
          ownerId: input.ownerId,
          name: effectiveName,
          description: effectiveDescription,
          icon: effectiveIcon,
          goal: effectiveGoal,
          amount: currentAmount,
          targetDate: effectiveTargetDate,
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

      // Atualização condicional impede dupla conversão concorrente e reverte a transação inteira se falhar
      const goalUpdated = await tx.goal.updateMany({
        where: {
          id: input.goalId,
          userId: input.ownerId,
          status: goalRow.status,
          convertedGroupId: null,
        },
        data: {
          status: "CONVERTED",
          convertedGroupId: created.id,
        },
      });

      if (goalUpdated.count === 0) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Esta meta já foi convertida em um grupo.",
        });
      }

      const sourceContributions = await tx.goalContribution.findMany({
        where: { goalId: input.goalId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });

      if (sourceContributions.length > 0) {
        const idMap = new Map<string, string>();
        for (const row of sourceContributions) {
          idMap.set(row.id, randomUUID());
        }

        const baseRows = sourceContributions.filter((row) => row.kind !== "REVERSAL");
        const reversalRows = sourceContributions.filter((row) => row.kind === "REVERSAL");

        // Remove da meta antes de inserir no grupo para liberar a restrição UNIQUE(transaction_id)
        await tx.goalContribution.deleteMany({
          where: { goalId: input.goalId },
        });

        if (baseRows.length > 0) {
          await tx.groupContribution.createMany({
            data: baseRows.map((row) => ({
              id: idMap.get(row.id)!,
              groupId: created.id,
              userId: row.userId,
              accountId: row.accountId,
              kind: "CONTRIBUTION",
              transactionId: row.transactionId,
              reversedContributionId: null,
              amount: row.amount,
              description: row.description,
              contributedAt: row.contributedAt,
              createdAt: row.createdAt,
            })),
          });
        }

        if (reversalRows.length > 0) {
          await tx.groupContribution.createMany({
            data: reversalRows.map((row) => ({
              id: idMap.get(row.id)!,
              groupId: created.id,
              userId: row.userId,
              accountId: row.accountId,
              kind: "REVERSAL",
              transactionId: null,
              reversedContributionId: row.reversedContributionId
                ? (idMap.get(row.reversedContributionId) ?? null)
                : null,
              amount: row.amount,
              description: row.description,
              contributedAt: row.contributedAt,
              createdAt: row.createdAt,
            })),
          });
        }
      }

      return {
        group: mapGroup(created),
        totalIntegrants: 1,
        currentUserRole: GroupMemberRole.OWNER,
      };
    });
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
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.goal !== undefined ? { goal: input.goal } : {}),
        ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    return mapGroup(row);
  }
}
