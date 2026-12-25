import { randomUUID } from "node:crypto";
import type { EmailProvider } from "../../../../shared/application/contracts/email-provider.contract.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../../../notifications/domain/enums/notification.enums.js";
import { FriendshipStatus } from "../../domain/enums/friendship.enums.js";
import type {
  FriendshipWithUsers,
  IFriendshipRepository,
} from "../../domain/interfaces/friendship-repository.interface.js";
import type { FriendshipDto, UserSearchResultDto } from "../dto/friendship.dto.js";

export interface FriendshipEmailNotificationDependencies {
  emailProvider: Pick<EmailProvider, "sendFriendRequest">;
  frontendUrl: string;
  logger: AppLogger;
}

function toFriendshipDto(record: FriendshipWithUsers, currentUserId: string): FriendshipDto {
  const { friendship, requester, addressee } = record;
  const isRequester = friendship.requesterId === currentUserId;

  return {
    id: friendship.id,
    status: friendship.status,
    direction: isRequester ? "SENT" : "RECEIVED",
    friend: isRequester ? addressee : requester,
    blockedById: friendship.blockedById,
    acceptedAt: friendship.acceptedAt ? friendship.acceptedAt.toISOString() : null,
    createdAt: friendship.createdAt.toISOString(),
    updatedAt: friendship.updatedAt.toISOString(),
  };
}

export class FriendshipsService {
  constructor(
    private readonly repository: IFriendshipRepository,
    private readonly emailNotifications?: FriendshipEmailNotificationDependencies,
    private readonly notificationsService?: NotificationsService,
  ) {}

  async areFriends(userAId: string, userBId: string): Promise<boolean> {
    if (!userAId || !userBId || userAId === userBId) {
      return false;
    }
    return this.repository.areFriends(userAId, userBId);
  }

  async searchUsers(params: {
    userId: string;
    query: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: UserSearchResultDto[]; meta: PaginationMeta }> {
    const trimmed = params.query.trim();
    if (trimmed.length < 2) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Informe pelo menos 2 caracteres para buscar usuários.",
      });
    }

    const result = await this.repository.searchUsers({
      currentUserId: params.userId,
      query: trimmed,
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items,
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async sendRequest(params: { requesterId: string; addresseeId: string }): Promise<FriendshipDto> {
    if (params.requesterId === params.addresseeId) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Não é possível enviar solicitação de amizade para si mesmo.",
      });
    }

    const addressee = await this.repository.findActiveUserById(params.addresseeId);
    if (!addressee) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário destinatário não encontrado.",
      });
    }

    const existing = await this.repository.findByPair(params.requesterId, params.addresseeId);
    if (existing) {
      if (existing.status === FriendshipStatus.BLOCKED) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Não é possível enviar solicitação de amizade para este usuário.",
        });
      }

      if (existing.status === FriendshipStatus.ACCEPTED) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Vocês já são amigos.",
        });
      }

      if (existing.status === FriendshipStatus.PENDING) {
        // Se o destinatário já havia enviado um convite para quem está solicitando agora, aceita automaticamente.
        if (existing.requesterId === params.addresseeId && existing.addresseeId === params.requesterId) {
          const accepted = await this.repository.updateStatus({
            id: existing.id,
            status: FriendshipStatus.ACCEPTED,
            acceptedAt: new Date(),
          });
          await this.notificationsService?.resolveAction({
            userId: params.requesterId,
            actionType: NotificationActionType.FRIEND_REQUEST,
            actionEntityId: existing.id,
          });
          await this.notificationsService?.emit({
            userId: params.addresseeId,
            category: NotificationCategory.SOCIAL,
            type: NotificationType.FRIEND_REQUEST_ACCEPTED,
            title: "Solicitação de amizade aceita",
            message: `${accepted.addressee.name} (@${accepted.addressee.username}) aceitou sua solicitação de amizade.`,
            actionUrl: "/friends",
            metadata: { friendshipId: accepted.friendship.id, friendId: accepted.addressee.id },
          });
          return toFriendshipDto(accepted, params.requesterId);
        }

        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Já existe uma solicitação de amizade pendente para este usuário.",
        });
      }
    }

    const allowsFriendRequests = await this.repository.allowsFriendRequests(params.addresseeId);
    if (!allowsFriendRequests) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Este usuário não está aceitando solicitações de amizade no momento.",
      });
    }

    if (existing) {
      // Se estava DECLINED, remove o registro antigo para permitir uma nova solicitação limpa.
      await this.repository.deleteById(existing.id);
    }

    const created = await this.repository.create({
      id: randomUUID(),
      requesterId: params.requesterId,
      addresseeId: params.addresseeId,
      status: FriendshipStatus.PENDING,
    });

    await this.notifyFriendRequestSent(created);
    await this.notificationsService?.emit({
      userId: params.addresseeId,
      category: NotificationCategory.SOCIAL,
      type: NotificationType.FRIEND_REQUEST_RECEIVED,
      title: "Novo convite de amizade",
      message: `${created.requester.name} (@${created.requester.username}) enviou uma solicitação de amizade.`,
      actionUrl: "/friends",
      actionType: NotificationActionType.FRIEND_REQUEST,
      actionEntityId: created.friendship.id,
      metadata: { friendshipId: created.friendship.id, requesterId: created.requester.id },
    });

    return toFriendshipDto(created, params.requesterId);
  }

  /** Envia notificação por e-mail em modo best-effort sem expor o e-mail do destinatário na API. */
  private async notifyFriendRequestSent(created: FriendshipWithUsers): Promise<void> {
    if (!this.emailNotifications) return;

    const addresseeContact = await this.repository.findActiveUserContactById(created.addressee.id);
    if (!addresseeContact?.email) return;

    const friendsUrl = new URL("/friends", this.emailNotifications.frontendUrl).toString();
    try {
      await this.emailNotifications.emailProvider.sendFriendRequest({
        email: addresseeContact.email,
        recipientName: addresseeContact.name,
        requesterName: created.requester.name,
        requesterUsername: created.requester.username,
        friendsUrl,
      });
      this.emailNotifications.logger.info({
        event: "friendships.request.email-sent",
        module: "friendships",
        message: "E-mail de notificação de convite de amizade enviado",
        context: { operation: "sendRequest", userId: created.requester.id },
      });
    } catch (error) {
      this.emailNotifications.logger.warn({
        event: "friendships.request.email-failed",
        module: "friendships",
        message: "Não foi possível enviar o e-mail de notificação do convite de amizade",
        context: { operation: "sendRequest", userId: created.requester.id },
        error,
      });
    }
  }

  async listAccepted(params: {
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: FriendshipDto[]; meta: PaginationMeta }> {
    const result = await this.repository.listByUser({
      userId: params.userId,
      status: FriendshipStatus.ACCEPTED,
      role: "any",
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map((item) => toFriendshipDto(item, params.userId)),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async listReceivedRequests(params: {
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: FriendshipDto[]; meta: PaginationMeta }> {
    const result = await this.repository.listByUser({
      userId: params.userId,
      status: FriendshipStatus.PENDING,
      role: "addressee",
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map((item) => toFriendshipDto(item, params.userId)),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async listSentRequests(params: {
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: FriendshipDto[]; meta: PaginationMeta }> {
    const result = await this.repository.listByUser({
      userId: params.userId,
      status: FriendshipStatus.PENDING,
      role: "requester",
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map((item) => toFriendshipDto(item, params.userId)),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  /** Lista exclusivamente usuários bloqueados pelo próprio usuário autenticado. */
  async listBlocked(params: {
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: FriendshipDto[]; meta: PaginationMeta }> {
    const result = await this.repository.listByUser({
      userId: params.userId,
      status: FriendshipStatus.BLOCKED,
      role: "blocker",
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map((item) => toFriendshipDto(item, params.userId)),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async acceptRequest(params: { friendshipId: string; userId: string }): Promise<FriendshipDto> {
    const friendship = await this.repository.findById(params.friendshipId);
    if (!friendship || !friendship.involvesUser(params.userId)) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Solicitação de amizade não encontrada.",
      });
    }

    if (friendship.addresseeId !== params.userId) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas o destinatário pode aceitar esta solicitação.",
      });
    }

    if (friendship.status !== FriendshipStatus.PENDING) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Esta solicitação de amizade não está pendente.",
      });
    }

    const updated = await this.repository.updateStatus({
      id: friendship.id,
      status: FriendshipStatus.ACCEPTED,
      acceptedAt: new Date(),
    });

    await this.notificationsService?.resolveAction({
      userId: params.userId,
      actionType: NotificationActionType.FRIEND_REQUEST,
      actionEntityId: friendship.id,
    });
    await this.notificationsService?.emit({
      userId: friendship.requesterId,
      category: NotificationCategory.SOCIAL,
      type: NotificationType.FRIEND_REQUEST_ACCEPTED,
      title: "Solicitação de amizade aceita",
      message: `${updated.addressee.name} (@${updated.addressee.username}) aceitou sua solicitação de amizade.`,
      actionUrl: "/friends",
      metadata: { friendshipId: friendship.id, friendId: updated.addressee.id },
    });

    return toFriendshipDto(updated, params.userId);
  }

  async declineRequest(params: { friendshipId: string; userId: string }): Promise<FriendshipDto> {
    const friendship = await this.repository.findById(params.friendshipId);
    if (!friendship || !friendship.involvesUser(params.userId)) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Solicitação de amizade não encontrada.",
      });
    }

    if (friendship.addresseeId !== params.userId) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas o destinatário pode recusar esta solicitação.",
      });
    }

    if (friendship.status !== FriendshipStatus.PENDING) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Esta solicitação de amizade não está pendente.",
      });
    }

    const updated = await this.repository.updateStatus({
      id: friendship.id,
      status: FriendshipStatus.DECLINED,
      acceptedAt: null,
    });

    await this.notificationsService?.resolveAction({
      userId: params.userId,
      actionType: NotificationActionType.FRIEND_REQUEST,
      actionEntityId: friendship.id,
    });

    return toFriendshipDto(updated, params.userId);
  }

  async removeOrCancel(params: { friendshipId: string; userId: string }): Promise<void> {
    const friendship = await this.repository.findById(params.friendshipId);
    if (!friendship || !friendship.involvesUser(params.userId)) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Amizade ou solicitação não encontrada.",
      });
    }

    if (friendship.status === FriendshipStatus.BLOCKED) {
      if (friendship.blockedById !== params.userId) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Você não tem permissão para remover este bloqueio.",
        });
      }
    } else if (friendship.status === FriendshipStatus.PENDING && friendship.requesterId !== params.userId) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas quem enviou a solicitação pode cancelá-la.",
      });
    }

    await this.repository.deleteById(friendship.id);
  }

  async blockUser(params: { friendshipId: string; userId: string }): Promise<FriendshipDto> {
    const friendship = await this.repository.findById(params.friendshipId);
    if (!friendship || !friendship.involvesUser(params.userId)) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Relação de amizade não encontrada.",
      });
    }

    if (friendship.status === FriendshipStatus.BLOCKED) {
      if (friendship.blockedById !== params.userId) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Você não tem permissão para alterar este bloqueio.",
        });
      }
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este usuário já está bloqueado.",
      });
    }

    const updated = await this.repository.updateStatus({
      id: friendship.id,
      status: FriendshipStatus.BLOCKED,
      blockedById: params.userId,
      acceptedAt: null,
    });

    return toFriendshipDto(updated, params.userId);
  }
}
