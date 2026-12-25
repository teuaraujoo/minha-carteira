import assert from "node:assert/strict";
import test from "node:test";
import { FriendshipsService } from "../../../src/modules/friendships/application/services/friendships.service.js";
import { Friendship } from "../../../src/modules/friendships/domain/entities/friendship.entity.js";
import { FriendshipStatus } from "../../../src/modules/friendships/domain/enums/friendship.enums.js";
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
} from "../../../src/modules/friendships/domain/interfaces/friendship-repository.interface.js";
import type { FriendRequestEmail } from "../../../src/shared/application/interfaces/auth-emails.interfaces.js";
import { noopLogger } from "../../../src/shared/application/logging/app-logger.js";

class InMemoryFriendshipRepository implements IFriendshipRepository {
  readonly users = new Map<string, PublicUserSummary>();
  readonly emails = new Map<string, string>();
  readonly items = new Map<string, Friendship>();
  readonly allowFriendRequestsMap = new Map<string, boolean>();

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

  async findActiveUserContactById(userId: string): Promise<ActiveUserContact | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    const email = this.emails.get(userId) ?? `${user.username}@example.com`;
    return { ...user, email };
  }

  async allowsFriendRequests(userId: string): Promise<boolean> {
    if (!this.users.has(userId)) return false;
    return this.allowFriendRequestsMap.get(userId) ?? true;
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

test("envia e-mail ao criar convite de amizade pendente sem expor o e-mail no DTO e tolera falha do provedor", async () => {
  const repo = new InMemoryFriendshipRepository();
  repo.users.set("u1", { id: "u1", name: "Ana", username: "ana" });
  repo.users.set("u2", { id: "u2", name: "Bruno", username: "bruno" });
  repo.emails.set("u2", "bruno@example.com");

  const sent: FriendRequestEmail[] = [];
  let shouldFail = false;
  const service = new FriendshipsService(repo, {
    emailProvider: {
      sendFriendRequest: async (input) => {
        if (shouldFail) throw new Error("Falha simulada");
        sent.push(input);
      },
    },
    frontendUrl: "https://carteira.example",
    logger: noopLogger,
  });

  const created = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  assert.equal(created.status, FriendshipStatus.PENDING);
  assert.equal("email" in created.friend, false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.email, "bruno@example.com");
  assert.equal(sent[0]?.requesterName, "Ana");
  assert.equal(sent[0]?.requesterUsername, "ana");
  assert.equal(sent[0]?.friendsUrl, "https://carteira.example/friends");

  // No aceite automático por convite cruzado, não dispara novo e-mail de convite pendente.
  const cross = await service.sendRequest({ requesterId: "u2", addresseeId: "u1" });
  assert.equal(cross.status, FriendshipStatus.ACCEPTED);
  assert.equal(sent.length, 1);

  // Falha no envio de e-mail não impede a criação do convite (best-effort).
  repo.users.set("u3", { id: "u3", name: "Carla", username: "carla" });
  repo.emails.set("u3", "carla@example.com");
  shouldFail = true;
  const createdDespiteEmailError = await service.sendRequest({ requesterId: "u1", addresseeId: "u3" });
  assert.equal(createdDespiteEmailError.status, FriendshipStatus.PENDING);
});

test("bloqueia novo convite de amizade quando destinatário desativa preferência, mantendo aceite de pendente existente", async () => {
  const repo = new InMemoryFriendshipRepository();
  repo.users.set("u1", { id: "u1", name: "Ana", username: "ana" });
  repo.users.set("u2", { id: "u2", name: "Bruno", username: "bruno" });
  repo.allowFriendRequestsMap.set("u2", false);

  const service = new FriendshipsService(repo);

  await assert.rejects(
    () => service.sendRequest({ requesterId: "u1", addresseeId: "u2" }),
    /não está aceitando solicitações de amizade/,
  );

  // Se u2 já tinha enviado solicitação pendente para u1 antes de u1 desativar, u1 ainda pode aceitar via envio cruzado.
  repo.allowFriendRequestsMap.set("u2", true);
  await service.sendRequest({ requesterId: "u2", addresseeId: "u1" });
  repo.allowFriendRequestsMap.set("u1", false);
  const accepted = await service.sendRequest({ requesterId: "u1", addresseeId: "u2" });
  assert.equal(accepted.status, FriendshipStatus.ACCEPTED);
});
