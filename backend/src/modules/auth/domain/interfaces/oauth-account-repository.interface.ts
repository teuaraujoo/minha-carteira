import type { OAuthProvider } from "../enums/auth.enums.js";

export interface OAuthAccountRecord {
  id: string;
  userId: string;
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateOAuthAccountInput {
  id?: string | undefined;
  userId: string;
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
  now?: Date | undefined;
}

export interface IOAuthAccountRepository {
  findByProviderAccount(
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<OAuthAccountRecord | null>;
  findProvidersByUserId(userId: string): Promise<OAuthProvider[]>;
  create(input: CreateOAuthAccountInput): Promise<OAuthAccountRecord>;
}
