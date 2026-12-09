import assert from "node:assert/strict";
import test from "node:test";
import { FriendshipsService } from "../../../src/modules/friendships/application/services/friendships.service.js";
import { Friendship } from "../../../src/modules/friendships/domain/entities/friendship.entity.js";
import { FriendshipStatus } from "../../../src/modules/friendships/domain/enums/friendship.enums.js";
import type {
  CreateFriendshipInput,
  FriendshipWithUsers,
  IFriendshipRepository,
  ListFriendshipsQuery,
  PublicUserSummary,
  SearchUsersWithFriendshipInput,
  UpdateFriendshipStatusInput,
  UserSearchRecord,
} from "../../../src/modules/friendships/domain/interfaces/friendship-repository.interface.js";

class InMemoryFriendshipRepository implements IFriendshipRepository {
  readonly users = new Map<string, PublicUserSummary>();
  readonly items = new Map<string, Friendship>();

  async findById(id: string): Promise<Friendship | null> {
    return this.items.get(id) ?? null;
  }

  async findByPair(userAId: string, userBId: string): Promise<Friendship | null> {
    for (const item of this.items.values()) {
      if (
        (item.requesterId === userAId && item.addresseeId === userBId) ||
        (item.requesterId === userBId && item.addresseeId === userAId)
      ) {
        return item;
      }
    }
    return null;
  }

  async findActiveUserById(userId: string): Promise<PublicUserSummary | null> {
    return this.users.get(userId) ?? null;
  }

  async create(input: CreateFriendshipInput): Promise<FriendshipWithUsers> {
    const now = new Date();
    const friendship = new Friendship({
      id: input.id,
      requesterId: input.requesterId,
      addresseeId: input.addresseeId,
      status: input.status,
      blockedById: null,
      acceptedAt: input.acceptedAt ?? null,
      createdAt: now,
      updatedAt: now,
    });
    this.items.set(friendship.id, friendship);
    return this.hydrate(friendship);
  }

  async updateStatus(input: UpdateFriendshipStatusInput): Promise<FriendshipWithUsers> {
    const existing = this.items.get(input.id)!;
    const updated = new Friendship({
      ...existing,
      status: input.status,
      blockedById: input.blockedById !== undefined ? input.blockedById : existing.blockedById,
      acceptedAt: input.acceptedAt !== undefined ? input.acceptedAt : existing.acceptedAt,
      updatedAt: new Date(),
    });
    this.items.set(updated.id, updated);
    return this.hydrate(updated);
  }

  async deleteById(id: string): Promise<void> {
    this.items.delete(id);
  }

  async listByUser(query: ListFriendshipsQuery): Promise<{ items: FriendshipWithUsers[]; total: number }> {
    const filtered = Array.from(this.items.values()).filter((item) => {
      if (item.status !== query.status) return false;
      if (query.role === "requester") return item.requesterId === query.userId;
      if (query.role === "addressee") return item.addresseeId === query.userId;
      if (query.role === "blocker") return item.blockedById === query.userId;
      return item.requesterId === query.userId || item.addresseeId === query.userId;
    });
    return {
      items: filtered.slice(query.offset, query.offset + query.limit).map((f) => this.hydrate(f)),
      total: filtered.length,
    };
  }

  async searchUsers(_input: SearchUsersWithFriendshipInput): Promise<{ items: UserSearchRecord[]; total: number }> {
    return { items: [], total: 0 };
  }

  async areFriends(userAId: string, userBId: string): Promise<boolean> {
    const pair = await this.findByPair(userAId, userBId);
    return pair?.status === FriendshipStatus.ACCEPTED;
  }

  private hydrate(friendship: Friendship): FriendshipWithUsers {
    return {
      friendship,
      requester: this.users.get(friendship.requesterId)!,
      addressee: this.users.get(friendship.addresseeId)!,
    };
  }
}

test("rejeita solicitação de amizade para si mesmo", async () => {
  const repo = new InMemoryFriendshipRepository();
  const service = new FriendshipsService(repo);
  await assert.rejects(() => service.sendRequest({ requesterId: "u1", addresseeId: "u1" }), /si mesmo/);
});

test("aceita automaticamente quando existe solicitação pendente invertida", async () => {
  const repo = new InMemoryFriendshipRepository();
  repo.users.set("u1", { id: "u1", name: "Ana", username: "ana" });
  repo.users.set("u2", { id: "u2", name: "Bruno", username: "bruno" });
  const service = new FriendshipsService(repo);

  const first = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  assert.equal(first.status, FriendshipStatus.PENDING);

  const cross = await service.sendRequest({ requesterId: "u2", addresseeId: "u1" });
  assert.equal(cross.status, FriendshipStatus.ACCEPTED);
  assert.equal(await service.areFriends("u1", "u2"), true);
});

test("impede que usuário bloqueado sobrescreva ou remova o bloqueio", async () => {
  const repo = new InMemoryFriendshipRepository();
  repo.users.set("u1", { id: "u1", name: "Ana", username: "ana" });
  repo.users.set("u2", { id: "u2", name: "Bruno", username: "bruno" });
  const service = new FriendshipsService(repo);

  const req = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  await service.acceptRequest({ friendshipId: req.id, userId: "u2" });
  await service.blockUser({ friendshipId: req.id, userId: "u1" });

  await assert.rejects(
    () => service.blockUser({ friendshipId: req.id, userId: "u2" }),
    /permissão/,
  );
  await assert.rejects(
    () => service.removeOrCancel({ friendshipId: req.id, userId: "u2" }),
    /permissão/,
  );
});

test("permite recusar solicitação e desfazer amizade", async () => {
  const repo = new InMemoryFriendshipRepository();
  repo.users.set("u1", { id: "u1", name: "Ana", username: "ana" });
  repo.users.set("u2", { id: "u2", name: "Bruno", username: "bruno" });
  const service = new FriendshipsService(repo);

  const req = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  const declined = await service.declineRequest({ friendshipId: req.id, userId: "u2" });
  assert.equal(declined.status, FriendshipStatus.DECLINED);

  const req2 = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  await service.acceptRequest({ friendshipId: req2.id, userId: "u2" });
  await service.removeOrCancel({ friendshipId: req2.id, userId: "u1" });
  assert.equal(await service.areFriends("u1", "u2"), false);
});

test("exibe usuários bloqueados apenas para quem aplicou o bloqueio e permite desbloquear", async () => {
  const repo = new InMemoryFriendshipRepository();
  repo.users.set("u1", { id: "u1", name: "Ana", username: "ana" });
  repo.users.set("u2", { id: "u2", name: "Bruno", username: "bruno" });
  const service = new FriendshipsService(repo);

  const req = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  await service.acceptRequest({ friendshipId: req.id, userId: "u2" });
  await service.blockUser({ friendshipId: req.id, userId: "u1" });

  // Quem bloqueou (u1) vê u2 na lista de bloqueados.
  const blockedForBlocker = await service.listBlocked({
    userId: "u1",
    page: 1,
    pageSize: 20,
    offset: 0,
  });
  assert.equal(blockedForBlocker.items.length, 1);
  assert.equal(blockedForBlocker.items[0]?.friend.id, "u2");
  assert.equal(blockedForBlocker.items[0]?.blockedById, "u1");

  // Quem foi bloqueado (u2) não vê o bloqueio na sua lista.
  const blockedForTarget = await service.listBlocked({
    userId: "u2",
    page: 1,
    pageSize: 20,
    offset: 0,
  });
  assert.equal(blockedForTarget.items.length, 0);

  // Quem bloqueou pode desbloquear via removeOrCancel.
  await service.removeOrCancel({ friendshipId: req.id, userId: "u1" });
  const afterUnblock = await service.listBlocked({
    userId: "u1",
    page: 1,
    pageSize: 20,
    offset: 0,
  });
  assert.equal(afterUnblock.items.length, 0);
});
