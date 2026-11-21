import type { AuthUser } from "../../../users/index.js";
import type { RequestMetadata } from "../../domain/interfaces/auth.interfaces.js";

export interface LoginInput {
  identifier: string;
  password: string;
  metadata?: RequestMetadata | undefined;
}

export interface LoginOutput {
  user: AuthUser;
}

export interface LoginSessionResult {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

export function mapLoginOutput(user: AuthUser): LoginOutput {
  return {
    user: {
      ...user,
      capabilities: [...user.capabilities],
    },
  };
}
