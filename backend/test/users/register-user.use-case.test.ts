import assert from "node:assert/strict";
import test from "node:test";
import { User, type NewUserProps } from "../../src/modules/users/domain/entities/users.entity.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";
import type { RegisterUserInput } from "../../src/modules/users/application/dto/register-user.dto.js";
import { UserService } from "../../src/modules/users/application/services/users.service.js";
import type { StorageOperations } from "../../src/modules/storage/domain/interfaces/storage.interfaces.js";
import { createUsersRepositoryDouble } from "./users-repository.double.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

const createdAt = new Date("2026-05-10T12:00:00.000Z");
const storage = {
  upload: async () => undefined,
  delete: async () => undefined,
  getPresignedUrl: async () => "",
  getActiveFileUrl: async () => null,
  replaceFileContent: async () => ({ file: {} as never, url: "", expiresAt: createdAt }),
} satisfies StorageOperations;

function service(
  repository: ReturnType<typeof createUsersRepositoryDouble>,
  passwordHasher: { hash(password: string): Promise<string>; compare(password: string, hash: string): Promise<boolean> },
) {
  return new UserService(
    repository,
    storage,
    { debug() { }, info() { }, warn() { }, error() { }, fatal() { }, async close() { } },
    passwordHasher,
    {} as PrismaClient,
  );
}

const validInput: RegisterUserInput = {
  username: " NewUser ",
  name: " New User ",
  email: " NEW@EXAMPLE.COM ",
  phone: "+5585999999999",
  password: "  password with spaces  ",
};

function existingUser(overrides: Partial<{
  username: string;
  email: string;
  phone: string;
}> = {}): User {
  return new User({
    id: "existing-user",
    ...User.prepareCreation({
      username: overrides.username ?? "existing-user",
      name: "Existing User",
      email: overrides.email ?? "existing@example.com",
      phone: overrides.phone ?? "+5585999999999",
      passwordHash: "existing-hash",
      createdAt,
    }),
  });
}

test("registers a normalized active USER and returns no password hash", async () => {
  let hashedPassword: string | undefined;
  let createdProps: NewUserProps | undefined;
  const userService = service(
    createUsersRepositoryDouble({
      async findByEmail(email) {
        assert.equal(email, "new@example.com");
        return null;
      },
      async findByUsername(username) {
        assert.equal(username, "newuser");
        return null;
      },
      async findByPhone(phone) {
        assert.equal(phone, "+5585999999999");
        return null;
      },
      async create(data) {
        createdProps = data;
        return new User({ id: "generated-user-id", ...data });
      },
    }),
    {
      async hash(password) {
        hashedPassword = password;
        return "bcrypt-hash";
      },
      async compare() { return false; },
    },
  );

  const result = await userService.registerUser(validInput);

  assert.equal(hashedPassword, validInput.password);
  assert.equal(createdProps?.username, "newuser");
  assert.equal(createdProps?.name, "New User");
  assert.equal(createdProps?.email, "new@example.com");
  assert.equal(createdProps?.passwordHash, "bcrypt-hash");
  assert.equal(createdProps?.role, "USER");
  assert.equal(createdProps?.status, "ACTIVE");
  assert.equal(createdProps?.inactivatedAt, null);
  assert.ok(createdProps?.createdAt instanceof Date);
  assert.equal(result.id, "generated-user-id");
  assert.equal("passwordHash" in result, false);
  assert.equal("password" in result, false);
});

test("rejects normalized duplicate email, username, or phone before hashing", async () => {
  for (const duplicate of ["email", "username", "phone"] as const) {
    let hashCalls = 0;
    let createCalls = 0;
    const userService = service(
      createUsersRepositoryDouble({
        findByEmail: async (email) => duplicate === "email" && email === "new@example.com"
          ? existingUser({ email: "new@example.com" })
          : null,
        findByUsername: async (username) => duplicate === "username" && username === "newuser"
          ? existingUser({ username: "newuser" })
          : null,
        findByPhone: async (phone) => duplicate === "phone" && phone === "+5585999999999"
          ? existingUser({ phone: "+5585999999999" })
          : null,
        create: async (data) => {
          createCalls++;
          return new User({ id: "unused-id", ...data });
        },
      }),
      {
        async hash() { hashCalls++; return "unused-hash"; },
        async compare() { return false; },
      },
    );

    await assert.rejects(
      userService.registerUser(validInput),
      (error: unknown) => error instanceof AppError && error.status === 409 && error.code === ErrorCode.CONFLICT,
    );
    assert.equal(hashCalls, 0);
    assert.equal(createCalls, 0);
  }
});

test("surfaces a persistence identity conflict to protect against registration races", async () => {
  const conflict = new AppError({ status: 409, code: ErrorCode.CONFLICT, message: "Conflito persistido." });
  const userService = service(
    createUsersRepositoryDouble({ create: async () => { throw conflict; } }),
    { async hash() { return "bcrypt-hash"; }, async compare() { return false; } },
  );

  await assert.rejects(userService.registerUser(validInput), (error) => error === conflict);
});

test("does not persist when the password hasher returns an empty hash", async () => {
  let createCalls = 0;
  const userService = service(
    createUsersRepositoryDouble({
      create: async (data) => {
        createCalls++;
        return new User({ id: "generated-user-id", ...data });
      },
    }),
    { async hash() { return ""; }, async compare() { return false; } },
  );

  await assert.rejects(userService.registerUser(validInput), {
    message: "O hash da senha é obrigatório.",
  });
  assert.equal(createCalls, 0);
});
