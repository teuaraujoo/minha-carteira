import type { PrismaClient } from "../../../../../generated/prisma/client.js";
import { Friendship } from "../../domain/entities/friendship.entity.js";
import { FriendshipStatus } from "../../domain/enums/friendship.enums.js";
import type {
  ActiveUserContact,
  CreateFriendshipInput,
  FriendshipWithUsers,
  IFriendshipRepository,
  ListFriendshipsQuery,
  PublicUserSummary,
  SearchUsersWithFriendshipInput,
  UpdateFriendshipStatusInput,
  UserSearchRecord,
} from "../../domain/interfaces/friendship-repository.interface.js";

const userSummarySelect = {
  id: true,
  name: true,
  username: true,
} as const;

function mapFriendship(row: {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: string;
  blockedById: string | null;
  acceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): Friendship {
  return new Friendship({
    id: row.id,
    requesterId: row.requesterId,
    addresseeId: row.addresseeId,
    status: row.status as FriendshipStatus,
    blockedById: row.blockedById,
    acceptedAt: row.acceptedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class PrismaFriendshipRepository implements IFriendshipRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<Friendship | null> {
    const row = await this.prisma.friendship.findUnique({ where: { id } });
    return row ? mapFriendship(row) : null;
  }

  async findByPair(userAId: string, userBId: string): Promise<Friendship | null> {
    const row = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userAId, addresseeId: userBId },
          { requesterId: userBId, addresseeId: userAId },
        ],
      },
    });
    return row ? mapFriendship(row) : null;
  }

  async findActiveUserById(userId: string): Promise<PublicUserSummary | null> {
    return this.prisma.user.findFirst({
      where: { id: userId, status: "ACTIVE" },
      select: userSummarySelect,
    });
  }

  async findActiveUserContactById(userId: string): Promise<ActiveUserContact | null> {
    return this.prisma.user.findFirst({
      where: { id: userId, status: "ACTIVE" },
      select: {
        ...userSummarySelect,
        email: true,
      },
    });
  }

  async allowsFriendRequests(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: "ACTIVE" },
      select: { allowFriendRequests: true },
    });
    return user?.allowFriendRequests ?? false;
  }

  async create(input: CreateFriendshipInput): Promise<FriendshipWithUsers> {
    const row = await this.prisma.friendship.create({
      data: {
        id: input.id,
        requesterId: input.requesterId,
        addresseeId: input.addresseeId,
        status: input.status,
        acceptedAt: input.acceptedAt ?? null,
      },
      include: {
        requester: { select: userSummarySelect },
        addressee: { select: userSummarySelect },
      },
    });

    return {
      friendship: mapFriendship(row),
      requester: row.requester,
      addressee: row.addressee,
    };
  }

  async updateStatus(input: UpdateFriendshipStatusInput): Promise<FriendshipWithUsers> {
    const row = await this.prisma.friendship.update({
      where: { id: input.id },
      data: {
        status: input.status,
        ...(input.blockedById !== undefined ? { blockedById: input.blockedById } : {}),
        ...(input.acceptedAt !== undefined ? { acceptedAt: input.acceptedAt } : {}),
      },
      include: {
        requester: { select: userSummarySelect },
        addressee: { select: userSummarySelect },
      },
    });

    return {
      friendship: mapFriendship(row),
      requester: row.requester,
      addressee: row.addressee,
    };
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.friendship.delete({ where: { id } });
  }

  async listByUser(query: ListFriendshipsQuery): Promise<{ items: FriendshipWithUsers[]; total: number }> {
    const roleFilter =
      query.role === "requester"
        ? { requesterId: query.userId }
        : query.role === "addressee"
          ? { addresseeId: query.userId }
          : query.role === "blocker"
            ? { blockedById: query.userId }
            : { OR: [{ requesterId: query.userId }, { addresseeId: query.userId }] };

    const where = {
      status: query.status,
      ...roleFilter,
    };

    const [rows, total] = await Promise.all([
      this.prisma.friendship.findMany({
        where,
        include: {
          requester: { select: userSummarySelect },
          addressee: { select: userSummarySelect },
        },
        orderBy: { updatedAt: "desc" },
        skip: query.offset,
        take: query.limit,
      }),
      this.prisma.friendship.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        friendship: mapFriendship(row),
        requester: row.requester,
        addressee: row.addressee,
      })),
      total,
    };
  }

  async searchUsers(input: SearchUsersWithFriendshipInput): Promise<{ items: UserSearchRecord[]; total: number }> {
    const where = {
      id: { not: input.currentUserId },
      status: "ACTIVE" as const,
      OR: [
        { username: { contains: input.query, mode: "insensitive" as const } },
        { name: { contains: input.query, mode: "insensitive" as const } },
      ],
    };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: userSummarySelect,
        orderBy: { name: "asc" },
        skip: input.offset,
        take: input.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    if (users.length === 0) {
      return { items: [], total };
    }

    const userIds = users.map((user) => user.id);
    const friendships = await this.prisma.friendship.findMany({
      where: {
        OR: [
          { requesterId: input.currentUserId, addresseeId: { in: userIds } },
          { addresseeId: input.currentUserId, requesterId: { in: userIds } },
        ],
      },
    });

    const friendshipByPeerId = new Map<string, (typeof friendships)[number]>();
    for (const f of friendships) {
      const peerId = f.requesterId === input.currentUserId ? f.addresseeId : f.requesterId;
      friendshipByPeerId.set(peerId, f);
    }

    return {
      items: users.map((user) => {
        const relation = friendshipByPeerId.get(user.id);
        // Não expõe o status de bloqueio para o usuário que foi bloqueado.
        const hideBlockedRelation =
          relation?.status === FriendshipStatus.BLOCKED &&
          relation.blockedById !== input.currentUserId;
        const visibleRelation = hideBlockedRelation ? undefined : relation;

        return {
          id: user.id,
          name: user.name,
          username: user.username,
          friendshipId: visibleRelation?.id ?? null,
          friendshipStatus: visibleRelation ? (visibleRelation.status as FriendshipStatus) : null,
          direction: visibleRelation
            ? visibleRelation.requesterId === input.currentUserId
              ? "SENT"
              : "RECEIVED"
            : null,
        };
      }),
      total,
    };
  }

  async areFriends(userAId: string, userBId: string): Promise<boolean> {
    const count = await this.prisma.friendship.count({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          { requesterId: userAId, addresseeId: userBId },
          { requesterId: userBId, addresseeId: userAId },
        ],
      },
    });
    return count > 0;
  }
}
