export { FriendshipsService } from "./application/services/friendships.service.js";
export { PrismaFriendshipRepository } from "./infrastructure/repositories/prisma-friendship.repository.js";
export { createFriendshipsRouter } from "./presentation/routes/friendships.routes.js";
export { FriendshipStatus } from "./domain/enums/friendship.enums.js";
export type { FriendshipDto, UserSearchResultDto } from "./application/dto/friendship.dto.js";
