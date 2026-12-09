import type { FriendshipStatus } from "../../domain/enums/friendship.enums.js";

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
