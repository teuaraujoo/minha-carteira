import type { FriendshipStatus } from "../enums/friendship.enums.js";

export interface FriendshipProps {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  blockedById: string | null;
  acceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Friendship {
  readonly id: string;
  readonly requesterId: string;
  readonly addresseeId: string;
  readonly status: FriendshipStatus;
  readonly blockedById: string | null;
  readonly acceptedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: FriendshipProps) {
    this.id = props.id;
    this.requesterId = props.requesterId;
    this.addresseeId = props.addresseeId;
    this.status = props.status;
    this.blockedById = props.blockedById;
    this.acceptedAt = props.acceptedAt;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  involvesUser(userId: string): boolean {
    return this.requesterId === userId || this.addresseeId === userId;
  }

  getPeerUserId(userId: string): string {
    return this.requesterId === userId ? this.addresseeId : this.requesterId;
  }
}
