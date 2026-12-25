import type { Friendship } from "../entities/friendship.entity.js";
import type { FriendshipStatus } from "../enums/friendship.enums.js";

export interface PublicUserSummary {
  id: string;
  name: string;
  username: string;
}

export interface ActiveUserContact extends PublicUserSummary {
  email: string;
}

export interface FriendshipWithUsers {
  friendship: Friendship;
  requester: PublicUserSummary;
  addressee: PublicUserSummary;
}

export interface CreateFriendshipInput {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  acceptedAt?: Date | null;
}

export interface UpdateFriendshipStatusInput {
  id: string;
  status: FriendshipStatus;
  blockedById?: string | null;
  acceptedAt?: Date | null;
}

export interface ListFriendshipsQuery {
  userId: string;
  status: FriendshipStatus;
  role?: "requester" | "addressee" | "blocker" | "any";
  offset: number;
  limit: number;
}

export interface SearchUsersWithFriendshipInput {
  currentUserId: string;
  query: string;
  offset: number;
  limit: number;
}

export interface UserSearchRecord extends PublicUserSummary {
  friendshipId: string | null;
  friendshipStatus: FriendshipStatus | null;
  direction: "SENT" | "RECEIVED" | null;
}

export interface IFriendshipRepository {
  findById(id: string): Promise<Friendship | null>;
  findByPair(userAId: string, userBId: string): Promise<Friendship | null>;
  findActiveUserById(userId: string): Promise<PublicUserSummary | null>;
  findActiveUserContactById(userId: string): Promise<ActiveUserContact | null>;
  allowsFriendRequests(userId: string): Promise<boolean>;
  create(input: CreateFriendshipInput): Promise<FriendshipWithUsers>;
  updateStatus(input: UpdateFriendshipStatusInput): Promise<FriendshipWithUsers>;
  deleteById(id: string): Promise<void>;
  listByUser(query: ListFriendshipsQuery): Promise<{ items: FriendshipWithUsers[]; total: number }>;
  searchUsers(input: SearchUsersWithFriendshipInput): Promise<{ items: UserSearchRecord[]; total: number }>;
  areFriends(userAId: string, userBId: string): Promise<boolean>;
}
