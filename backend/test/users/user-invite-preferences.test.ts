import assert from "node:assert/strict";
import test from "node:test";
import { User } from "../../src/modules/users/domain/entities/users.entity.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { updateUserProfileSchema } from "../../src/modules/users/presentation/schemas/users.schemas.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import type { StorageOperations } from "../../src/modules/storage/domain/interfaces/storage.interfaces.js";
import { createUsersRepositoryDouble } from "./users-repository.double.js";
import { createUserService } from "./user-service.test-support.js";

const userId = "123e4567-e89b-42d3-a456-426614174000";
const createdAt = new Date("2026-01-01T00:00:00.000Z");

function activeUser(): User {
  return new User({
    id: userId,
    username: "teco-user",
    name: "Teco User",
    email: "teco@example.com",
    phone: "+5585999999999",
    role: UserRoles.USER,
    passwordHash: "hash-secreto",
    capabilities: [],
    status: UserStatus.ACTIVE,
    allowFriendRequests: true,
    allowGroupInvites: true,
    createdAt,
    updatedAt: createdAt,
    inactivatedAt: null,
  });
}

function storage(): StorageOperations {
  return {
    upload: async () => undefined,
    delete: async () => undefined,
    getPresignedUrl: async () => "",
    getActiveFileUrl: async () => null,
    replaceFileContent: async () => ({ file: {} as never, url: "", expiresAt: createdAt }),
  };
}

test("retorna e atualiza preferências de convites de amizade e grupos no perfil", async () => {
  const user = activeUser();
  const saved: User[] = [];
  const repository = createUsersRepositoryDouble({
    findActiveById: async () => user,
    save: async (profile) => { saved.push(profile); return profile; },
  });
  const service = createUserService(repository, storage(), noopLogger);

  const initial = await service.getMyProfile(userId);
  assert.equal(initial.allowFriendRequests, true);
  assert.equal(initial.allowGroupInvites, true);

  const updated = await service.updateMyProfile({
    userId,
    allowFriendRequests: false,
    allowGroupInvites: false,
  });

  assert.equal(updated.allowFriendRequests, false);
  assert.equal(updated.allowGroupInvites, false);
  assert.equal(saved.length, 1);
  assert.equal(saved[0]?.allowFriendRequests, false);
  assert.equal(saved[0]?.allowGroupInvites, false);
});

test("updateUserProfileSchema aceita atualização isolada das preferências de convite", () => {
  const onlyFriends = updateUserProfileSchema.safeParse({ allowFriendRequests: false });
  assert.equal(onlyFriends.success, true);

  const onlyGroups = updateUserProfileSchema.safeParse({ allowGroupInvites: true });
  assert.equal(onlyGroups.success, true);

  const empty = updateUserProfileSchema.safeParse({});
  assert.equal(empty.success, false);
});
