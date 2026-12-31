import { randomUUID } from "node:crypto";
import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import type { FriendshipsService } from "../../../friendships/application/services/friendships.service.js";
import type { NotificationsService } from "../../../notifications/application/services/notifications.service.js";
import {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../../../notifications/domain/enums/notification.enums.js";
import { GroupMemberRole, GroupMemberStatus, GroupStatus } from "../../domain/enums/group.enums.js";
import type {
  GroupListRecord,
  IGroupRepository,
} from "../../domain/interfaces/group-repository.interface.js";
import type {
  GroupMemberWithUser,
  IGroupMemberRepository,
} from "../../domain/interfaces/group-member-repository.interface.js";
import type {
  GroupContributionWithDetails,
  IGroupContributionRepository,
} from "../../domain/interfaces/group-contribution-repository.interface.js";
import type {
  GroupContributionDto,
  GroupContributionsResponseDto,
  GroupDetailDto,
  GroupMemberDto,
  GroupSummaryDto,
  PendingGroupInviteDto,
} from "../dto/group.dto.js";

function toGroupSummaryDto(record: GroupListRecord): GroupSummaryDto {
  const { group, totalIntegrants, currentUserRole } = record;
  return {
    id: group.id,
    ownerId: group.ownerId,
    name: group.name,
    description: group.description,
    icon: group.icon,
    goal: group.goal,
    amount: group.amount,
    progressPercentage: group.getProgressPercentage(),
    remainingAmount: group.getRemainingAmount(),
    targetDate: group.targetDate ? group.targetDate.toISOString() : null,
    status: group.status,
    totalIntegrants,
    currentUserRole,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
  };
}

function toGroupMemberDto(record: GroupMemberWithUser): GroupMemberDto {
  const { member, user, totalContributed } = record;
  return {
    id: member.id,
    groupId: member.groupId,
    userId: member.userId,
    name: user.name,
    username: user.username,
    role: member.role,
    status: member.status,
    totalContributed,
    enteredAt: member.enteredAt ? member.enteredAt.toISOString() : null,
    leftAt: member.leftAt ? member.leftAt.toISOString() : null,
    createdAt: member.createdAt.toISOString(),
  };
}

function toContributionDto(record: GroupContributionWithDetails): GroupContributionDto {
  const { contribution, user, account } = record;
  return {
    id: contribution.id,
    groupId: contribution.groupId,
    userId: contribution.userId,
    userName: user.name,
    userUsername: user.username,
    accountId: contribution.accountId,
    accountName: account?.name ?? null,
    kind: contribution.kind,
    transactionId: contribution.transactionId,
    amount: contribution.amount,
    description: contribution.description,
    contributedAt: contribution.contributedAt.toISOString(),
    createdAt: contribution.createdAt.toISOString(),
  };
}

export class GroupsService {
  constructor(
    private readonly groupRepository: IGroupRepository,
    private readonly groupMemberRepository: IGroupMemberRepository,
    private readonly groupContributionRepository: IGroupContributionRepository,
    private readonly friendshipsService: FriendshipsService,
    private readonly notificationsService?: NotificationsService,
  ) {}

  private async validateAndDeduplicateInvitees(
    ownerId: string,
    inviteeIds?: string[],
  ): Promise<string[]> {
    const uniqueInvitees = Array.from(new Set((inviteeIds ?? []).filter((id) => id !== ownerId)));

    for (const inviteeId of uniqueInvitees) {
      const friends = await this.friendshipsService.areFriends(ownerId, inviteeId);
      if (!friends) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Só é possível convidar usuários que já são seus amigos.",
        });
      }

      const allowsInvites = await this.groupMemberRepository.allowsGroupInvites(inviteeId);
      if (!allowsInvites) {
        throw new AppError({
          status: 403,
          code: ErrorCode.FORBIDDEN,
          message: "Um ou mais usuários selecionados não estão aceitando convites para grupos no momento.",
        });
      }
    }

    return uniqueInvitees;
  }

  async createGroup(params: {
    ownerId: string;
    name: string;
    description?: string | null;
    icon?: string | null;
    goal?: number | null;
    targetDate?: Date | null;
    inviteeIds?: string[];
  }): Promise<GroupSummaryDto> {
    const uniqueInvitees = await this.validateAndDeduplicateInvitees(
      params.ownerId,
      params.inviteeIds,
    );

    const created = await this.groupRepository.create({
      id: randomUUID(),
      ownerId: params.ownerId,
      ownerMemberId: randomUUID(),
      name: params.name.trim(),
      description: params.description !== undefined ? (params.description?.trim() || null) : null,
      icon: params.icon !== undefined ? (params.icon?.trim() || null) : null,
      goal: params.goal ?? null,
      targetDate: params.targetDate ?? null,
      inviteeMembers: uniqueInvitees.map((userId) => ({ id: randomUUID(), userId })),
    });

    await this.notifyGroupInvites(created.group.id, created.group.name, uniqueInvitees);

    return toGroupSummaryDto(created);
  }

  async createGroupFromGoal(params: {
    ownerId: string;
    goalId: string;
    name?: string;
    description?: string | null;
    icon?: string | null;
    goal?: number | null;
    targetDate?: Date | null;
    inviteeIds?: string[];
  }): Promise<GroupSummaryDto> {
    const uniqueInvitees = await this.validateAndDeduplicateInvitees(
      params.ownerId,
      params.inviteeIds,
    );

    const created = await this.groupRepository.createFromGoal({
      groupId: randomUUID(),
      ownerId: params.ownerId,
      ownerMemberId: randomUUID(),
      goalId: params.goalId,
      ...(params.name !== undefined ? { name: params.name.trim() } : {}),
      ...(params.description !== undefined
        ? { description: params.description?.trim() || null }
        : {}),
      ...(params.icon !== undefined ? { icon: params.icon?.trim() || null } : {}),
      ...(params.goal !== undefined ? { goal: params.goal } : {}),
      ...(params.targetDate !== undefined ? { targetDate: params.targetDate } : {}),
      inviteeMembers: uniqueInvitees.map((userId) => ({ id: randomUUID(), userId })),
    });

    await this.notifyGroupInvites(created.group.id, created.group.name, uniqueInvitees);

    return toGroupSummaryDto(created);
  }

  async listGroups(params: {
    userId: string;
    status?: GroupStatus;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: GroupSummaryDto[]; meta: PaginationMeta }> {
    const result = await this.groupRepository.listByMemberUser({
      userId: params.userId,
      ...(params.status !== undefined ? { status: params.status } : {}),
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map(toGroupSummaryDto),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async listPendingInvites(params: {
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ items: PendingGroupInviteDto[]; meta: PaginationMeta }> {
    const result = await this.groupMemberRepository.listPendingInvitesByUser({
      userId: params.userId,
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      items: result.items.map((item) => ({
        memberId: item.member.id,
        groupId: item.group.id,
        groupName: item.group.name,
        groupDescription: item.group.description,
        groupIcon: item.group.icon,
        goal: item.group.goal,
        amount: item.group.amount,
        targetDate: item.group.targetDate ? item.group.targetDate.toISOString() : null,
        status: item.group.status,
        totalIntegrants: item.group.totalIntegrants,
        invitedBy: item.invitedBy,
        createdAt: item.member.createdAt.toISOString(),
      })),
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async getGroupDetail(params: { groupId: string; userId: string }): Promise<GroupDetailDto> {
    const record = await this.groupRepository.findByIdWithCount(params.groupId, params.userId);
    if (!record) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    const members = await this.groupMemberRepository.listByGroup(params.groupId);
    return {
      ...toGroupSummaryDto(record),
      members: members.map(toGroupMemberDto),
    };
  }

  async updateGroup(params: {
    groupId: string;
    userId: string;
    name?: string;
    description?: string | null;
    icon?: string | null;
    goal?: number | null;
    targetDate?: Date | null;
    status?: GroupStatus;
  }): Promise<GroupSummaryDto> {
    const existing = await this.groupRepository.findById(params.groupId);
    if (!existing) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    if (existing.ownerId !== params.userId) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas o criador do grupo pode atualizar estas configurações.",
      });
    }

    if (existing.status !== GroupStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Não é possível alterar um grupo que já foi concluído ou encerrado.",
      });
    }

    await this.groupRepository.update({
      id: params.groupId,
      ...(params.name !== undefined ? { name: params.name.trim() } : {}),
      ...(params.description !== undefined ? { description: params.description?.trim() || null } : {}),
      ...(params.icon !== undefined ? { icon: params.icon?.trim() || null } : {}),
      ...(params.goal !== undefined ? { goal: params.goal } : {}),
      ...(params.targetDate !== undefined ? { targetDate: params.targetDate } : {}),
      ...(params.status !== undefined ? { status: params.status } : {}),
    });

    const refreshed = await this.groupRepository.findByIdWithCount(params.groupId, params.userId);
    if (!refreshed) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    return toGroupSummaryDto(refreshed);
  }

  async inviteFriend(params: { groupId: string; inviterId: string; userId: string }): Promise<GroupMemberDto> {
    const group = await this.groupRepository.findById(params.groupId);
    if (!group) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    if (group.status !== GroupStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Não é possível convidar participantes para um grupo encerrado.",
      });
    }

    const inviterMembership = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.inviterId);
    if (!inviterMembership || inviterMembership.status !== GroupMemberStatus.ACCEPTED) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Você precisa participar do grupo para convidar amigos.",
      });
    }

    if (params.inviterId === params.userId) {
      throw new AppError({
        status: 400,
        code: ErrorCode.VALIDATION_ERROR,
        message: "Não é possível convidar a si mesmo para o grupo.",
      });
    }

    const targetActive = await this.groupMemberRepository.userExistsAndActive(params.userId);
    if (!targetActive) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário convidado não encontrado.",
      });
    }

    const areFriends = await this.friendshipsService.areFriends(params.inviterId, params.userId);
    if (!areFriends) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Só é possível convidar usuários que possuem amizade aceita com você.",
      });
    }

    const existingMember = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.userId);
    if (existingMember) {
      if (existingMember.status === GroupMemberStatus.ACCEPTED) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Este usuário já faz parte do grupo.",
        });
      }
      if (existingMember.status === GroupMemberStatus.PENDING) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Já existe um convite pendente para este usuário.",
        });
      }
    }

    const allowsInvites = await this.groupMemberRepository.allowsGroupInvites(params.userId);
    if (!allowsInvites) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Este usuário não está aceitando convites para grupos no momento.",
      });
    }

    const invited = await this.groupMemberRepository.upsertInvite({
      id: existingMember?.id ?? randomUUID(),
      groupId: params.groupId,
      userId: params.userId,
      invitedById: params.inviterId,
      role: GroupMemberRole.MEMBER,
      status: GroupMemberStatus.PENDING,
    });

    await this.notifyGroupInvites(group.id, group.name, [params.userId]);

    return toGroupMemberDto(invited);
  }

  async acceptInvite(params: { groupId: string; userId: string }): Promise<GroupMemberDto> {
    const member = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.userId);
    if (!member || member.status !== GroupMemberStatus.PENDING) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Convite de grupo pendente não encontrado.",
      });
    }

    const updated = await this.groupMemberRepository.updateStatus({
      id: member.id,
      status: GroupMemberStatus.ACCEPTED,
      enteredAt: new Date(),
      leftAt: null,
    });

    await this.notificationsService?.resolveAction({
      userId: params.userId,
      actionType: NotificationActionType.GROUP_INVITE,
      actionEntityId: params.groupId,
    });

    return toGroupMemberDto(updated);
  }

  async declineInvite(params: { groupId: string; userId: string }): Promise<GroupMemberDto> {
    const member = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.userId);
    if (!member || member.status !== GroupMemberStatus.PENDING) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Convite de grupo pendente não encontrado.",
      });
    }

    const updated = await this.groupMemberRepository.updateStatus({
      id: member.id,
      status: GroupMemberStatus.DECLINED,
    });

    await this.notificationsService?.resolveAction({
      userId: params.userId,
      actionType: NotificationActionType.GROUP_INVITE,
      actionEntityId: params.groupId,
    });

    return toGroupMemberDto(updated);
  }

  async leaveGroup(params: { groupId: string; userId: string }): Promise<void> {
    const member = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.userId);
    if (!member || member.status !== GroupMemberStatus.ACCEPTED) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Participação ativa no grupo não encontrada.",
      });
    }

    if (member.role === GroupMemberRole.OWNER) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "O criador do grupo não pode sair sem encerrar ou concluir o grupo.",
      });
    }

    await this.groupMemberRepository.updateStatus({
      id: member.id,
      status: GroupMemberStatus.LEFT,
      leftAt: new Date(),
    });
  }

  async removeMember(params: { groupId: string; ownerId: string; memberId: string }): Promise<void> {
    const group = await this.groupRepository.findById(params.groupId);
    if (!group) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    if (group.ownerId !== params.ownerId) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas o criador do grupo pode remover participantes.",
      });
    }

    const member = await this.groupMemberRepository.findById(params.memberId);
    if (!member || member.groupId !== params.groupId) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Integrante não encontrado neste grupo.",
      });
    }

    if (member.role === GroupMemberRole.OWNER || member.userId === params.ownerId) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Não é possível remover o criador do grupo.",
      });
    }

    await this.groupMemberRepository.updateStatus({
      id: member.id,
      status: GroupMemberStatus.REMOVED,
      leftAt: new Date(),
    });
  }

  async contribute(params: {
    groupId: string;
    userId: string;
    accountId: string;
    amount: number;
    description?: string | null;
    contributedAt?: Date;
  }): Promise<{ contribution: GroupContributionDto; groupAmount: number }> {
    const group = await this.groupRepository.findById(params.groupId);
    if (!group) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    if (group.status !== GroupStatus.ACTIVE) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Só é possível registrar contribuições em grupos ativos.",
      });
    }

    const membership = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.userId);
    if (!membership || membership.status !== GroupMemberStatus.ACCEPTED) {
      throw new AppError({
        status: 403,
        code: ErrorCode.FORBIDDEN,
        message: "Apenas participantes ativos do grupo podem registrar contribuições.",
      });
    }

    const account = await this.groupContributionRepository.findActiveAccountForUser(params.accountId, params.userId);
    if (!account) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Conta financeira ativa não encontrada para este usuário.",
      });
    }

    const cleanDescription = params.description?.trim() || null;
    const transactionDescription = (cleanDescription ?? `Contribuição: ${group.name}`).slice(0, 120);

    const result = await this.groupContributionRepository.recordContributionWithTransaction({
      contributionId: randomUUID(),
      transactionId: randomUUID(),
      groupId: params.groupId,
      userId: params.userId,
      accountId: params.accountId,
      amount: params.amount,
      description: cleanDescription,
      transactionDescription,
      contributedAt: params.contributedAt ?? new Date(),
    });

    await this.notifyGroupContribution(
      params.groupId,
      group.name,
      params.userId,
      result.contribution.user.name,
      params.amount,
    );

    return {
      contribution: toContributionDto(result.contribution),
      groupAmount: result.updatedGroupAmount,
    };
  }

  private async notifyGroupInvites(
    groupId: string,
    groupName: string,
    inviteeIds: string[],
  ): Promise<void> {
    if (!this.notificationsService || inviteeIds.length === 0) return;
    await this.notificationsService.emitMany(
      inviteeIds.map((inviteeId) => ({
        userId: inviteeId,
        category: NotificationCategory.SOCIAL,
        type: NotificationType.GROUP_INVITE_RECEIVED,
        title: "Convite para grupo",
        message: `Você recebeu um convite para participar do grupo "${groupName}".`,
        actionUrl: "/groups",
        actionType: NotificationActionType.GROUP_INVITE,
        actionEntityId: groupId,
        metadata: { groupId, groupName },
      })),
    );
  }

  private async notifyGroupContribution(
    groupId: string,
    groupName: string,
    contributorUserId: string,
    contributorName: string,
    amount: number,
  ): Promise<void> {
    if (!this.notificationsService) return;
    try {
      const members = await this.groupMemberRepository.listByGroup(groupId);
      const recipients = members.filter(
        (item) =>
          item.member.userId !== contributorUserId &&
          item.member.status === GroupMemberStatus.ACCEPTED,
      );
      if (recipients.length === 0) return;

      const formattedAmount = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(amount);

      await this.notificationsService.emitMany(
        recipients.map((recipient) => ({
          userId: recipient.member.userId,
          category: NotificationCategory.SOCIAL,
          type: NotificationType.GROUP_CONTRIBUTION_RECEIVED,
          title: `Novo aporte em "${groupName}"`,
          message: `${contributorName} contribuiu com ${formattedAmount} no grupo "${groupName}".`,
          actionUrl: `/groups/${groupId}`,
          metadata: { groupId, contributorUserId, amount },
        })),
      );
    } catch {
      // Falhas ao listar destinatários não devem abortar a contribuição já persistida.
    }
  }

  async listContributions(params: {
    groupId: string;
    userId: string;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ data: GroupContributionsResponseDto; meta: PaginationMeta }> {
    const membership = await this.groupMemberRepository.findByGroupAndUser(params.groupId, params.userId);
    if (!membership || membership.status !== GroupMemberStatus.ACCEPTED) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Grupo não encontrado.",
      });
    }

    const [listResult, series] = await Promise.all([
      this.groupContributionRepository.listByGroup({
        groupId: params.groupId,
        offset: params.offset,
        limit: params.pageSize,
      }),
      this.groupContributionRepository.getSeriesByGroup(params.groupId),
    ]);

    return {
      data: {
        items: listResult.items.map(toContributionDto),
        series,
      },
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        listResult.total,
      ),
    };
  }
}
