"use client";

import { clearAppQueryCache } from "@/lib/query-client";
import {
  apiRequest,
  clearCsrfTokenCache,
  ensureCsrfToken,
} from "@/services/api-client";

export type OAuthProvider = "GOOGLE";

export interface PublicAccessPolicyResponse {
  inviteOnlyEnabled: boolean;
}

export interface RequestMfaPayload {
  email: string;
  challengeId?: string;
}

export interface RequestMfaResponse {
  sent: true;
  challengeId: string;
  nextAttemptAt: string;
}

export type IdentifyEmailResponse =
  | {
      isRegistered: true;
      hasPassword?: boolean;
      authProviders?: OAuthProvider[];
    }
  | ({ isRegistered: false } & RequestMfaResponse);

export type OnboardingStatusResponse =
  | { active: false }
  | {
      active: true;
      email: string;
      oauthProvider?: OAuthProvider;
      suggestedName?: string | null;
    };

export interface ValidateMfaPayload {
  challengeId: string;
  code: string;
}

export interface ValidateMfaResponse {
  accessToken: string;
  isRegistered: boolean;
}

export interface RegisterPayload {
  name: string;
  username: string;
  email: string;
  phone: string;
  password?: string;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RequestPasswordResetPayload {
  email: string;
}

export interface RequestPasswordResetResponse {
  message: string;
}

export interface ConfirmPasswordResetPayload {
  token: string;
  password: string;
  passwordConfirmation: string;
}

export interface RequestAccountReactivationPayload {
  email: string;
}

export interface RequestAccountReactivationResponse {
  message: string;
}

export interface ConfirmAccountReactivationPayload {
  token: string;
}

export interface AuthenticatedUserSummary {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  capabilities: string[];
}

export const authService = {
  getGoogleOAuthStartUrl(): string {
    return "/api/v1/auth/oauth/google/start";
  },

  async getAccessPolicy(): Promise<PublicAccessPolicyResponse> {
    const { data } = await apiRequest<PublicAccessPolicyResponse>(
      "/api/v1/auth/access-policy",
      {
        method: "GET",
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async initCsrf(): Promise<string> {
    return ensureCsrfToken();
  },

  async identifyEmail(
    payload: { email: string },
  ): Promise<IdentifyEmailResponse> {
    const { data } = await apiRequest<IdentifyEmailResponse>(
      "/api/v1/auth/identify",
      {
        method: "POST",
        body: payload,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async getOnboardingStatus(): Promise<OnboardingStatusResponse> {
    const { data } = await apiRequest<OnboardingStatusResponse>(
      "/api/v1/auth/onboarding",
      {
        method: "GET",
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async requestMfa(payload: RequestMfaPayload): Promise<RequestMfaResponse> {
    const { data } = await apiRequest<RequestMfaResponse>(
      "/api/v1/auth/request-mfa",
      {
        method: "POST",
        body: payload,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async validateMfa(payload: ValidateMfaPayload): Promise<ValidateMfaResponse> {
    const { data } = await apiRequest<ValidateMfaResponse>(
      "/api/v1/auth/validate-mfa",
      {
        method: "POST",
        body: payload,
        skipAuthRefresh: true,
      },
    );
    clearAppQueryCache();
    return data;
  },

  async register(payload: RegisterPayload): Promise<AuthenticatedUserSummary> {
    const body: RegisterPayload = {
      name: payload.name,
      username: payload.username,
      email: payload.email,
      phone: payload.phone,
      ...(payload.password !== undefined ? { password: payload.password } : {}),
    };
    const { data } = await apiRequest<AuthenticatedUserSummary>(
      "/api/v1/auth/register",
      {
        method: "POST",
        body,
        skipAuthRefresh: true,
      },
    );
    clearAppQueryCache();
    return data;
  },

  async login(payload: LoginPayload): Promise<RequestMfaResponse> {
    const { data } = await apiRequest<RequestMfaResponse>(
      "/api/v1/auth/login",
      {
        method: "POST",
        body: payload,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async requestPasswordReset(
    payload: RequestPasswordResetPayload,
  ): Promise<RequestPasswordResetResponse> {
    const { data } = await apiRequest<RequestPasswordResetResponse>(
      "/api/v1/auth/password-reset",
      {
        method: "POST",
        body: payload,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async confirmPasswordReset(
    payload: ConfirmPasswordResetPayload,
  ): Promise<void> {
    await apiRequest<void>("/api/v1/auth/password-reset/confirm", {
      method: "POST",
      body: payload,
      skipAuthRefresh: true,
    });
  },

  async requestAccountReactivation(
    payload: RequestAccountReactivationPayload,
  ): Promise<RequestAccountReactivationResponse> {
    const { data } = await apiRequest<RequestAccountReactivationResponse>(
      "/api/v1/auth/account-reactivation",
      {
        method: "POST",
        body: payload,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  async confirmAccountReactivation(
    payload: ConfirmAccountReactivationPayload,
  ): Promise<void> {
    await apiRequest<void>("/api/v1/auth/account-reactivation/confirm", {
      method: "POST",
      body: payload,
      skipAuthRefresh: true,
    });
  },

  async logout(): Promise<void> {
    try {
      await apiRequest<void>("/api/v1/auth/logout", {
        method: "POST",
        skipAuthRefresh: true,
      });
    } finally {
      clearCsrfTokenCache();
      clearAppQueryCache();
    }
  },
};
