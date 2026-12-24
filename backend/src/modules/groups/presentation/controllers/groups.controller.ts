import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import { sendCreated, sendNoContent, sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { GroupsService } from "../../application/services/groups.service.js";
import {
  createGroupContributionSchema,
  createGroupFromGoalSchema,
  createGroupSchema,
  groupIdParamSchema,
  groupMemberParamSchema,
  inviteFriendSchema,
  listGroupsQuerySchema,
  updateGroupSchema,
} from "../schemas/group.schemas.js";

type AuthenticatedRequest = Request & {
  auth?: { userId: string; sessionId: string };
};

export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  async create(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const parsed = createGroupSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para criação do grupo inválidos.", parsed.error);
    }

    const group = await this.groupsService.createGroup({
      ownerId: userId,
      name: parsed.data.name,
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.icon !== undefined ? { icon: parsed.data.icon } : {}),
      ...(parsed.data.goal !== undefined ? { goal: parsed.data.goal } : {}),
      ...(parsed.data.targetDate !== undefined ? { targetDate: parsed.data.targetDate } : {}),
      ...(parsed.data.inviteeIds !== undefined ? { inviteeIds: parsed.data.inviteeIds } : {}),
    });

    sendCreated(response, group);
  }

  async createFromGoal(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const parsed = createGroupFromGoalSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para conversão da meta em grupo inválidos.", parsed.error);
    }

    const group = await this.groupsService.createGroupFromGoal({
      ownerId: userId,
      goalId: parsed.data.goalId,
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.icon !== undefined ? { icon: parsed.data.icon } : {}),
      ...(parsed.data.goal !== undefined ? { goal: parsed.data.goal } : {}),
      ...(parsed.data.targetDate !== undefined ? { targetDate: parsed.data.targetDate } : {}),
      ...(parsed.data.inviteeIds !== undefined ? { inviteeIds: parsed.data.inviteeIds } : {}),
    });

    sendCreated(response, group);
  }

  async list(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const { page, pageSize, ...filterQuery } = request.query;
    const pagination = parsePagination({ page, pageSize });
    const parsedFilter = listGroupsQuerySchema.safeParse(filterQuery);
    if (!parsedFilter.success) {
      throw validationError("Parâmetros de listagem de grupos inválidos.", parsedFilter.error);
    }

    const result = await this.groupsService.listGroups({
      userId,
      ...(parsedFilter.data.status !== undefined ? { status: parsedFilter.data.status } : {}),
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async listInvites(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const pagination = parsePagination(request.query);
    const result = await this.groupsService.listPendingInvites({
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.items, result.meta);
  }

  async getById(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const detail = await this.groupsService.getGroupDetail({ groupId, userId });
    sendSuccess(response, detail);
  }

  async update(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const parsed = updateGroupSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para atualização do grupo inválidos.", parsed.error);
    }

    const updated = await this.groupsService.updateGroup({
      groupId,
      userId,
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.icon !== undefined ? { icon: parsed.data.icon } : {}),
      ...(parsed.data.goal !== undefined ? { goal: parsed.data.goal } : {}),
      ...(parsed.data.targetDate !== undefined ? { targetDate: parsed.data.targetDate } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    });

    sendSuccess(response, updated);
  }

  async invite(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const parsed = inviteFriendSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para convite de grupo inválidos.", parsed.error);
    }

    const member = await this.groupsService.inviteFriend({
      groupId,
      inviterId: userId,
      userId: parsed.data.userId,
    });

    sendCreated(response, member);
  }

  async acceptInvite(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const member = await this.groupsService.acceptInvite({ groupId, userId });
    sendSuccess(response, member);
  }

  async declineInvite(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const member = await this.groupsService.declineInvite({ groupId, userId });
    sendSuccess(response, member);
  }

  async leave(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    await this.groupsService.leaveGroup({ groupId, userId });
    sendNoContent(response);
  }

  async removeMember(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const parsed = groupMemberParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Identificadores de grupo ou integrante inválidos.", parsed.error);
    }

    await this.groupsService.removeMember({
      groupId: parsed.data.groupId,
      ownerId: userId,
      memberId: parsed.data.memberId,
    });

    sendNoContent(response);
  }

  async contribute(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const parsed = createGroupContributionSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para contribuição inválidos.", parsed.error);
    }

    const result = await this.groupsService.contribute({
      groupId,
      userId,
      accountId: parsed.data.accountId,
      amount: parsed.data.amount,
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.contributedAt !== undefined ? { contributedAt: parsed.data.contributedAt } : {}),
    });

    sendCreated(response, result);
  }

  async listContributions(request: Request, response: Response): Promise<void> {
    const userId = requireUserId(request);
    const groupId = parseGroupIdParam(request);
    const pagination = parsePagination(request.query);
    const result = await this.groupsService.listContributions({
      groupId,
      userId,
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.data, result.meta);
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

function parseGroupIdParam(request: Request): string {
  const parsed = groupIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    throw validationError("Identificador do grupo inválido.", parsed.error);
  }
  return parsed.data.groupId;
}

function validationError(message: string, error: { flatten: () => unknown }): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    details: error.flatten(),
  });
}
