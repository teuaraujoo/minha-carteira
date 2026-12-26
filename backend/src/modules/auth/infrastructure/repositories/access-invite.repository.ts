import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { AccessInviteStatus as PrismaAccessInviteStatus } from "../../../../../generated/prisma/enums.js";
import { INVITE_ONLY_SETTING_KEY } from "../../domain/constants/auth.constants.js";
import { AccessInviteStatus } from "../../domain/enums/auth.enums.js";
import type {
  AccessInviteRecord,
  IAccessInviteRepository,
  ReplacePendingInviteInput,
} from "../../domain/interfaces/access-invite-repository.interface.js";

export interface PrismaAccessInviteScope {
  accessInvite: Pick<
    PrismaClient["accessInvite"],
    "findFirst" | "updateMany" | "create"
  >;
}

export interface PrismaAccessInviteClient {
  systemSetting: Pick<PrismaClient["systemSetting"], "findUnique">;
  accessInvite: Pick<
    PrismaClient["accessInvite"],
    "findFirst" | "updateMany" | "create"
  >;
  $transaction<T>(fn: (tx: PrismaAccessInviteScope) => Promise<T>): Promise<T>;
}

export class PrismaAccessInviteRepository implements IAccessInviteRepository {
  constructor(private readonly prisma: PrismaAccessInviteClient) {}

  async isInviteOnlyEnabled(): Promise<boolean> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: INVITE_ONLY_SETTING_KEY },
      select: { value: true },
    });
    return setting?.value.trim().toLowerCase() === "true";
  }

  async findLatestPendingByEmail(email: string): Promise<AccessInviteRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const record = await this.prisma.accessInvite.findFirst({
      where: {
        email: normalizedEmail,
        status: PrismaAccessInviteStatus.PENDING,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return record ? mapRecord(record) : null;
  }

  async replacePendingInvite(input: ReplacePendingInviteInput): Promise<AccessInviteRecord> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.accessInvite.updateMany({
        where: {
          email: normalizedEmail,
          status: PrismaAccessInviteStatus.PENDING,
        },
        data: {
          status: PrismaAccessInviteStatus.REVOKED,
          revokedAt: input.now,
          updatedAt: input.now,
        },
      });

      return tx.accessInvite.create({
        data: {
          id: input.id,
          email: normalizedEmail,
          status: PrismaAccessInviteStatus.PENDING,
          invitedByUserId: input.invitedByUserId,
          usedByUserId: null,
          expiresAt: input.expiresAt,
          usedAt: null,
          revokedAt: null,
          createdAt: input.now,
          updatedAt: input.now,
        },
      });
    });

    return mapRecord(created);
  }

  async markRevoked(inviteId: string, revokedAt: Date): Promise<void> {
    await this.prisma.accessInvite.updateMany({
      where: {
        id: inviteId,
        status: PrismaAccessInviteStatus.PENDING,
      },
      data: {
        status: PrismaAccessInviteStatus.REVOKED,
        revokedAt,
        updatedAt: revokedAt,
      },
    });
  }

  async markUsedByEmail(email: string, usedByUserId: string, usedAt: Date): Promise<number> {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await this.prisma.accessInvite.updateMany({
      where: {
        email: normalizedEmail,
        status: PrismaAccessInviteStatus.PENDING,
      },
      data: {
        status: PrismaAccessInviteStatus.USED,
        usedByUserId,
        usedAt,
        updatedAt: usedAt,
      },
    });
    return result.count;
  }
}

function mapRecord(row: {
  id: string;
  email: string;
  status: string;
  invitedByUserId: string | null;
  usedByUserId: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): AccessInviteRecord {
  return {
    id: row.id,
    email: row.email,
    status: row.status as AccessInviteStatus,
    invitedByUserId: row.invitedByUserId,
    usedByUserId: row.usedByUserId,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
