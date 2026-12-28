import { UserDeactivationSource as PrismaUserDeactivationSource, UserStatus, type PrismaClient } from "../../../../../generated/prisma/client.js";
import type {
  IInactiveAccountPurgeRepository,
  InactiveAccountPurgeCandidate,
  UserStoredFileKey,
} from "../../domain/interfaces/inactive-account-purge.repository.interface.js";

export class PrismaInactiveAccountPurgeRepository implements IInactiveAccountPurgeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findInactiveUsersBatch(params: {
    cutoffDate: Date;
    limit: number;
    excludeUserIds: string[];
  }): Promise<InactiveAccountPurgeCandidate[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        status: UserStatus.INACTIVE,
        inactivatedAt: { lt: params.cutoffDate },
        OR: [
          { deactivatedByType: null },
          { NOT: { deactivatedByType: PrismaUserDeactivationSource.ADMIN } },
        ],
        ...(params.excludeUserIds.length > 0 ? { id: { notIn: params.excludeUserIds } } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        inactivatedAt: true,
      },
      orderBy: { inactivatedAt: "asc" },
      take: params.limit,
    });

    return rows
      .filter((row): row is typeof row & { inactivatedAt: Date } => row.inactivatedAt !== null)
      .map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        inactivatedAt: row.inactivatedAt,
      }));
  }

  async listUserStoredFiles(userId: string): Promise<UserStoredFileKey[]> {
    return this.prisma.storedFile.findMany({
      where: { ownerUserId: userId },
      select: { id: true, storageKey: true },
    });
  }

  async purgeUserAccount(userId: string): Promise<{ transferredGroupsCount: number }> {
    return this.prisma.$transaction(async (tx) => {
      let transferredGroupsCount = 0;

      const ownedGroups = await tx.group.findMany({
        where: { ownerId: userId },
        select: { id: true },
      });

      for (const group of ownedGroups) {
        const nextOwner = await tx.groupMember.findFirst({
          where: {
            groupId: group.id,
            userId: { not: userId },
            status: "ACCEPTED",
          },
          orderBy: [{ enteredAt: "asc" }, { createdAt: "asc" }],
          select: { id: true, userId: true },
        });

        if (nextOwner) {
          await tx.group.update({
            where: { id: group.id },
            data: { ownerId: nextOwner.userId },
          });
          await tx.groupMember.update({
            where: { id: nextOwner.id },
            data: { role: "OWNER" },
          });
          transferredGroupsCount += 1;
        } else {
          // Grupo sem outros participantes ativos: remove contribuições antes para respeitar onDelete: Restrict em Transaction.
          await tx.groupContribution.deleteMany({ where: { groupId: group.id } });
          await tx.group.delete({ where: { id: group.id } });
        }
      }

      // Quebra dependências com onDelete: Restrict apontando para Transaction e Category antes de excluir o usuário.
      await tx.groupContribution.deleteMany({ where: { userId } });
      await tx.goalContribution.deleteMany({ where: { userId } });
      await tx.transaction.deleteMany({ where: { userId } });

      await tx.user.delete({ where: { id: userId } });

      return { transferredGroupsCount };
    });
  }
}
