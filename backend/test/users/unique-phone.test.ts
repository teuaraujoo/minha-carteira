import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { UserService } from "../../src/modules/users/application/services/users.service.js";
import { User } from "../../src/modules/users/domain/entities/users.entity.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { PrismaUsersRepository } from "../../src/modules/users/infrastructure/repositories/users.repository.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";
import type { StorageOperations } from "../../src/modules/storage/domain/interfaces/storage.interfaces.js";

function createTestUser(overrides: Partial<ConstructorParameters<typeof User>[0]> = {}): User {
  const now = new Date("2026-12-09T10:00:00.000Z");
  return new User({
    id: "11111111-1111-4111-8111-111111111111",
    username: "ana.silva",
    name: "Ana Silva",
    email: "ana@example.com",
    phone: "+5511999990001",
    role: UserRoles.USER,
    passwordHash: "$2b$12$hash-fake",
    capabilities: [],
    status: UserStatus.ACTIVE,
    createdAt: now,
    updatedAt: now,
    inactivatedAt: null,
    ...overrides,
  });
}

function createFixture(existingUsers: User[]) {
  const users = [...existingUsers];
  const repository = {
    findById: async (id: string) => users.find((u) => u.id === id) ?? null,
    findActiveById: async (id: string) => users.find((u) => u.id === id && u.isActive()) ?? null,
    findByEmail: async (email: string) => users.find((u) => u.email === email.trim().toLowerCase()) ?? null,
    findByUsername: async (username: string) => users.find((u) => u.username === username.trim().toLowerCase()) ?? null,
    findByPhone: async (phone: string) => users.find((u) => u.phone === phone.trim()) ?? null,
    findByIdentifier: async () => null,
    create: async (data: Parameters<UserService["registerUser"]>[0] extends never ? never : ReturnType<typeof User.prepareCreation>) => {
      const created = new User({
        id: "22222222-2222-4222-8222-222222222222",
        ...data,
      });
      users.push(created);
      return created;
    },
    save: async (user: User) => {
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx >= 0) users[idx] = user;
      return user;
    },
    deleteById: async () => undefined,
    findInactiveBefore: async (_date: Date, pagination: { page: number; pageSize: number; offset: number }) => ({
      items: [],
      pagination: { page: pagination.page, pageSize: pagination.pageSize, total: 0, totalPages: 0 },
    }),
  };

  const storage = {
    getActiveFileUrl: async () => null,
    replaceFileContent: async () => {
      throw new Error("not used");
    },
  } as unknown as StorageOperations;

  const service = new UserService(
    repository,
    storage,
    noopLogger,
    { hash: async (v) => `hashed:${v}`, compare: async () => true },
    {} as unknown as PrismaClient,
  );

  return { service, users };
}

test("registerUser bloqueia cadastro com número de telefone já vinculado a outra conta", async () => {
  const existing = createTestUser({ phone: "+5511999990001" });
  const { service } = createFixture([existing]);

  await assert.rejects(
    service.registerUser({
      name: "Bruno Lima",
      username: "bruno.lima",
      email: "bruno@example.com",
      phone: "+5511999990001",
      password: "SenhaForte@123",
    }),
    (error: unknown) =>
      error instanceof AppError
      && error.status === 409
      && error.code === ErrorCode.CONFLICT
      && error.message === "Este número de telefone já está em uso.",
  );
});

test("updateMyProfile bloqueia troca para telefone de outro usuário, mas permite manter o próprio número", async () => {
  const ana = createTestUser({
    id: "11111111-1111-4111-8111-111111111111",
    username: "ana.silva",
    email: "ana@example.com",
    phone: "+5511999990001",
  });
  const bruno = createTestUser({
    id: "22222222-2222-4222-8222-222222222222",
    username: "bruno.lima",
    email: "bruno@example.com",
    phone: "+5511999990002",
  });
  const { service } = createFixture([ana, bruno]);

  await assert.rejects(
    service.updateMyProfile({ userId: ana.id, phone: "+5511999990002" }),
    (error: unknown) =>
      error instanceof AppError
      && error.status === 409
      && error.message === "Este número de telefone já está em uso.",
  );

  const samePhone = await service.updateMyProfile({
    userId: ana.id,
    name: "Ana Paula Silva",
    phone: "+5511999990001",
  });
  assert.equal(samePhone.name, "Ana Paula Silva");
  assert.equal(samePhone.phone, "+5511999990001");
});

test("PrismaUsersRepository traduz violação 23505/users_phone_key do trigger para 409 Conflict", async () => {
  const repo = new PrismaUsersRepository({
    user: {
      create: async () => {
        const err = new Error("Este número de telefone já está em uso.") as Error & {
          code?: string;
          meta?: Record<string, unknown>;
        };
        err.code = "P2002";
        err.meta = { target: ["users_phone_key"] };
        throw err;
      },
    },
  } as unknown as PrismaClient);

  await assert.rejects(
    repo.create(
      User.prepareCreation({
        username: "carla.souza",
        name: "Carla Souza",
        email: "carla@example.com",
        phone: "+5511999990001",
        passwordHash: "$2b$12$hash",
        createdAt: new Date("2026-12-09T10:00:00.000Z"),
      }),
    ),
    (error: unknown) =>
      error instanceof AppError
      && error.status === 409
      && error.message === "Este número de telefone já está em uso.",
  );
});
