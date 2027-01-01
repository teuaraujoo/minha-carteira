import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { OAuthProvider } from "../../domain/enums/auth.enums.js";
import type {
  CreateOAuthAccountInput,
  IOAuthAccountRepository,
  OAuthAccountRecord,
} from "../../domain/interfaces/oauth-account-repository.interface.js";

export type PrismaOAuthAccountClient = Pick<PrismaClient, "userOAuthAccount">;

export class PrismaOAuthAccountRepository implements IOAuthAccountRepository {
  constructor(private readonly prisma: PrismaOAuthAccountClient) {}

  async findByProviderAccount(
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<OAuthAccountRecord | null> {
    const found = await this.prisma.userOAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId,
        },
      },
    });
    return found ? toRecord(found) : null;
  }

  async findProvidersByUserId(userId: string): Promise<OAuthProvider[]> {
    const rows = await this.prisma.userOAuthAccount.findMany({
      where: { userId },
      select: { provider: true },
      distinct: ["provider"],
      orderBy: [{ provider: "asc" }],
    });
    return rows.map((row) => row.provider as OAuthProvider);
  }

  async create(input: CreateOAuthAccountInput): Promise<OAuthAccountRecord> {
    const now = input.now ?? new Date();
    const normalizedEmail = input.email.trim().toLowerCase();
    try {
      const created = await this.prisma.userOAuthAccount.create({
        data: {
          id: input.id ?? randomUUID(),
          userId: input.userId,
          provider: input.provider,
          providerAccountId: input.providerAccountId,
          email: normalizedEmail,
          createdAt: now,
          updatedAt: now,
        },
      });
      return toRecord(created);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const existing = await this.findByProviderAccount(
          input.provider,
          input.providerAccountId,
        );
        if (existing) {
          if (existing.userId === input.userId) {
            return existing;
          }
          throw new AppError({
            status: 409,
            code: ErrorCode.CONFLICT,
            message: "Esta conta Google já está vinculada a outro usuário.",
            cause: error,
          });
        }
      }
      throw error;
    }
  }
}

function toRecord(row: {
  id: string;
  userId: string;
  provider: string;
  providerAccountId: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}): OAuthAccountRecord {
  return {
    id: row.id,
    userId: row.userId,
    provider: row.provider as OAuthProvider,
    providerAccountId: row.providerAccountId,
    email: row.email,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  return "code" in error && (error.code === "P2002" || error.code === "23505");
}
