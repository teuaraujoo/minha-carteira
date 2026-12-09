import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import { sendCreated, sendNoContent, sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { FriendshipsService } from "../../application/services/friendships.service.js";
import {
  friendshipIdParamSchema,
  searchUsersQuerySchema,
  sendFriendshipRequestSchema,
} from "../schemas/friendship.schemas.js";

type AuthenticatedRequest = Request & {
  auth?: { userId: string; sessionId: string };
};

export class FriendshipsController {
  constructor(private readonly friendshipsService: FriendshipsService) {}

  async searchUsers(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const { page, pageSize, ...filterQuery } = request.query;
    const pagination = parsePagination({ page, pageSize });
    const parsed = searchUsersQuerySchema.safeParse(filterQuery);
    if (!parsed.success) {
      throw validationError("Parâmetros de busca de usuários inválidos.", parsed.error);
    }

    const result = await this.friendshipsService.searchUsers({
      userId,
      query: parsed.data.q,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async sendRequest(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const parsed = sendFriendshipRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para solicitação de amizade inválidos.", parsed.error);
    }

    const friendship = await this.friendshipsService.sendRequest({
      requesterId: userId,
      addresseeId: parsed.data.addresseeId,
    });

    sendCreated(response, friendship);
  }

  async listAccepted(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const pagination = parsePagination(request.query);
    const result = await this.friendshipsService.listAccepted({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async listReceived(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const pagination = parsePagination(request.query);
    const result = await this.friendshipsService.listReceivedRequests({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async listSent(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const pagination = parsePagination(request.query);
    const result = await this.friendshipsService.listSentRequests({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async listBlocked(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const pagination = parsePagination(request.query);
    const result = await this.friendshipsService.listBlocked({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async accept(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const friendshipId = parseFriendshipIdParam(request);
    const friendship = await this.friendshipsService.acceptRequest({ friendshipId, userId });
    sendSuccess(response, friendship);
  }

  async decline(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const friendshipId = parseFriendshipIdParam(request);
    const friendship = await this.friendshipsService.declineRequest({ friendshipId, userId });
    sendSuccess(response, friendship);
  }

  async remove(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const friendshipId = parseFriendshipIdParam(request);
    await this.friendshipsService.removeOrCancel({ friendshipId, userId });
    sendNoContent(response);
  }

  async block(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const friendshipId = parseFriendshipIdParam(request);
    const friendship = await this.friendshipsService.blockUser({ friendshipId, userId });
    sendSuccess(response, friendship);
  }
}

function requireUserId(request: Request): string {
  const userId = (request as AuthenticatedRequest).auth?.userId;
  if (!userId) {
    throw new AppError({
      status: 401,
      code: ErrorCode.UNAUTHORIZED,
      message: "Autenticação necessária.",
    });
  }
  return userId;
}

function parseFriendshipIdParam(request: Request): string {
  const parsed = friendshipIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    throw validationError("Identificador da amizade inválido.", parsed.error);
  }
  return parsed.data.friendshipId;
}

function validationError(message: string, error: { flatten: () => unknown }): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    details: error.flatten(),
  });
}
