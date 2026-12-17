"use client";

import { apiRequest } from "@/services/api-client";

export type FriendshipStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "BLOCKED";

export interface FriendUserDto {
  id: string;
  name: string;
  username: string;
}

export interface FriendshipDto {
  id: string;
  status: FriendshipStatus;
  direction: "SENT" | "RECEIVED";
  friend: FriendUserDto;
  blockedById: string | null;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserSearchResultDto {
  id: string;
  name: string;
  username: string;
  friendshipId: string | null;
  friendshipStatus: FriendshipStatus | null;
  direction: "SENT" | "RECEIVED" | null;
}

export interface PaginationMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export const friendshipsService = {
  async searchUsers(q: string, page = 1, pageSize = 20): Promise<{ items: UserSearchResultDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<UserSearchResultDto[], PaginationMetaDto>(
      "/api/v1/friendships/users/search",
      { query: { q, page, pageSize } },
    );
    return { items: data, meta };
  },

  async listFriends(page = 1, pageSize = 20): Promise<{ items: FriendshipDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<FriendshipDto[], PaginationMetaDto>(
      "/api/v1/friendships",
      { query: { page, pageSize } },
    );
    return { items: data, meta };
  },

  async listReceivedRequests(page = 1, pageSize = 20): Promise<{ items: FriendshipDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<FriendshipDto[], PaginationMetaDto>(
      "/api/v1/friendships/requests/received",
      { query: { page, pageSize } },
    );
    return { items: data, meta };
  },

  async listSentRequests(page = 1, pageSize = 20): Promise<{ items: FriendshipDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<FriendshipDto[], PaginationMetaDto>(
      "/api/v1/friendships/requests/sent",
      { query: { page, pageSize } },
    );
    return { items: data, meta };
  },

  async listBlocked(page = 1, pageSize = 20): Promise<{ items: FriendshipDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<FriendshipDto[], PaginationMetaDto>(
      "/api/v1/friendships/blocked",
      { query: { page, pageSize } },
    );
    return { items: data, meta };
  },

  async sendRequest(addresseeId: string): Promise<FriendshipDto> {
    const { data } = await apiRequest<FriendshipDto>("/api/v1/friendships", {
      method: "POST",
      body: { addresseeId },
    });
    return data;
  },

  async acceptRequest(friendshipId: string): Promise<FriendshipDto> {
    const { data } = await apiRequest<FriendshipDto>(`/api/v1/friendships/${friendshipId}/accept`, {
      method: "PATCH",
    });
    return data;
  },

  async declineRequest(friendshipId: string): Promise<FriendshipDto> {
    const { data } = await apiRequest<FriendshipDto>(`/api/v1/friendships/${friendshipId}/decline`, {
      method: "PATCH",
    });
    return data;
  },

  async blockUser(friendshipId: string): Promise<FriendshipDto> {
    const { data } = await apiRequest<FriendshipDto>(`/api/v1/friendships/${friendshipId}/block`, {
      method: "PATCH",
    });
    return data;
  },

  async removeOrCancel(friendshipId: string): Promise<void> {
    await apiRequest<void>(`/api/v1/friendships/${friendshipId}`, {
      method: "DELETE",
    });
  },
};
