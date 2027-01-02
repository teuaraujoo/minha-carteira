import { User } from "../../src/modules/users/domain/entities/users.entity.js";
import type { IUsersRepository } from "../../src/modules/users/domain/interfaces/users-repository.interface.js";

export function createUsersRepositoryDouble(
  overrides: Partial<IUsersRepository> = {},
): IUsersRepository {
  return {
    findById: async () => null,
    findActiveById: async () => null,
    findByEmail: async () => null,
    findByUsername: async () => null,
    findByPhone: async () => null,
    findByIdentifier: async () => null,
    create: async (data) => new User({ id: "generated-user-id", ...data }),
    save: async (user) => user,
    deleteById: async () => undefined,
    findInactiveBefore: async (_date, pagination) => ({
      items: [],
      pagination: {
        page: pagination.page,
        pageSize: pagination.pageSize,
        total: 0,
        totalPages: 0,
      },
    }),
    ...overrides,
  };
}
