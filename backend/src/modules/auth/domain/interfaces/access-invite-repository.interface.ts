import type { AccessInviteStatus } from "../enums/auth.enums.js";

export interface AccessInviteRecord {
  id: string;
  email: string;
  status: AccessInviteStatus;
  invitedByUserId: string | null;
  usedByUserId: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReplacePendingInviteInput {
  id: string;
  email: string;
  invitedByUserId: string;
  expiresAt: Date;
  now: Date;
}

export interface IAccessInviteRepository {
  isInviteOnlyEnabled(): Promise<boolean>;
  findLatestPendingByEmail(email: string): Promise<AccessInviteRecord | null>;
  replacePendingInvite(input: ReplacePendingInviteInput): Promise<AccessInviteRecord>;
  markRevoked(inviteId: string, revokedAt: Date): Promise<void>;
  markUsedByEmail(email: string, usedByUserId: string, usedAt: Date): Promise<number>;
}
