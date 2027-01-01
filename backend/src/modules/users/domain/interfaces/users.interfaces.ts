import type { UserCapabilities, UserDeactivationSource, UserRoles, UserStatus } from "../enums/users.enums.js";

export interface AuthUser {
  id: string;
  role: UserRoles;
  capabilities: UserCapabilities[];
  status: UserStatus;
}

export interface AuthUserCredentials {
  id: string;
  email: string;
  passwordHash: string | null;
  status: UserStatus;
}

export interface PasswordResetRecipient {
  id: string;
  email: string;
}

export interface AccountReactivationRecipient {
  id: string;
  email: string;
  deactivatedByType?: UserDeactivationSource | null;
}

export interface UserAuthEmailStatus {
  id: string;
  email: string;
  status: UserStatus;
  inactivatedAt: Date | null;
  deactivatedByType: UserDeactivationSource | null;
}
