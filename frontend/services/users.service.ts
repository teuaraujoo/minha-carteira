"use client";

import { clearAppQueryCache } from "@/lib/query-client";
import { apiRequest } from "@/services/api-client";
import type { OAuthProvider } from "@/services/auth.service";

export interface UserProfileDto {
  id: string;
  username: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  capabilities: string[];
  allowFriendRequests: boolean;
  allowGroupInvites: boolean;
  createdAt: string;
  updatedAt: string;
  inactivatedAt: string | null;
  hasPassword?: boolean;
  authProviders?: OAuthProvider[];
  profileImage: {
    url: string;
    expiresAt: string;
  } | null;
}

export interface UpdateUserProfilePayload {
  name?: string;
  phone?: string;
  allowFriendRequests?: boolean;
  allowGroupInvites?: boolean;
}

export interface UploadProfileImageResponse {
  url: string;
  expiresAt: string;
}

export const usersService = {
  async getMe(): Promise<UserProfileDto> {
    const { data } = await apiRequest<UserProfileDto>("/api/v1/users/me");
    return data;
  },

  async updateMe(payload: UpdateUserProfilePayload): Promise<UserProfileDto> {
    const { data } = await apiRequest<UserProfileDto>("/api/v1/users/me", {
      method: "PATCH",
      body: payload,
    });
    return data;
  },

  async uploadProfileImage(file: File): Promise<UploadProfileImageResponse> {
    const formData = new FormData();
    formData.append("profileImage", file);
    const { data } = await apiRequest<UploadProfileImageResponse>(
      "/api/v1/users/me/profile-image",
      {
        method: "POST",
        body: formData,
      },
    );
    return data;
  },

  async deactivateMe(): Promise<void> {
    await apiRequest<void>("/api/v1/users/me/deactivate", {
      method: "POST",
    });
    clearAppQueryCache();
  },
};
