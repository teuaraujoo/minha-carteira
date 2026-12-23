import {
  createGroupContributionSchema,
  createGroupSchema,
  inviteFriendSchema,
  listGroupsQuerySchema,
  updateGroupSchema,
} from "../../../../modules/groups/presentation/schemas/group.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  jsonRequestBody,
  mergeQueryParams,
  noContentResponse,
  paginatedResponse,
  paginationQueryParams,
  schemaRef,
  standardErrorResponses,
  successResponse,
  uuidPathParam,
  zodObjectToQueryParams,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const groupsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/groups": {
    post: {
      operationId: "createGroup",
      tags: ["Grupos"],
      summary: "Cria um grupo compartilhado",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createGroupSchema, "Dados do novo grupo."),
      responses: {
        201: successResponse("Grupo criado com sucesso.", schemaRef("Group")),
        ...standardErrorResponses([400, 401, 403]),
      },
    },
    get: {
      operationId: "listGroups",
      tags: ["Grupos"],
      summary: "Lista grupos em que o usuário participa",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(listGroupsQuerySchema, {
          status: "Filtra por status do grupo.",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse("Grupos listados com sucesso.", schemaRef("Group")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/groups/invites": {
    get: {
      operationId: "listGroupInvites",
      tags: ["Grupos"],
      summary: "Lista convites pendentes de grupos para o usuário",
      security: authSecurity,
      parameters: paginationQueryParams(),
      responses: {
        200: paginatedResponse("Convites listados com sucesso.", schemaRef("Group")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/groups/{groupId}": {
    get: {
      operationId: "getGroupById",
      tags: ["Grupos"],
      summary: "Obtém detalhes e membros de um grupo",
      security: authSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      responses: {
        200: successResponse("Detalhes do grupo retornados.", schemaRef("Group")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
    patch: {
      operationId: "updateGroup",
      tags: ["Grupos"],
      summary: "Atualiza informações de um grupo (administrador)",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      requestBody: jsonRequestBody(updateGroupSchema, "Campos de atualização do grupo."),
      responses: {
        200: successResponse("Grupo atualizado com sucesso.", schemaRef("Group")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/groups/{groupId}/invites": {
    post: {
      operationId: "inviteFriendToGroup",
      tags: ["Grupos"],
      summary: "Convida um amigo para o grupo",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      requestBody: jsonRequestBody(inviteFriendSchema, "UUID do usuário convidado."),
      responses: {
        201: successResponse("Convite enviado com sucesso.", schemaRef("GroupMember")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/groups/{groupId}/invites/accept": {
    patch: {
      operationId: "acceptGroupInvite",
      tags: ["Grupos"],
      summary: "Aceita convite pendente para o grupo",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      responses: {
        200: successResponse("Convite aceito com sucesso.", schemaRef("GroupMember")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/groups/{groupId}/invites/decline": {
    patch: {
      operationId: "declineGroupInvite",
      tags: ["Grupos"],
      summary: "Recusa convite pendente para o grupo",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      responses: {
        200: successResponse("Convite recusado com sucesso.", schemaRef("GroupMember")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/groups/{groupId}/leave": {
    patch: {
      operationId: "leaveGroup",
      tags: ["Grupos"],
      summary: "Sai voluntariamente de um grupo",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      responses: {
        204: noContentResponse("Saída do grupo realizada com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/groups/{groupId}/members/{memberId}": {
    delete: {
      operationId: "removeGroupMember",
      tags: ["Grupos"],
      summary: "Remove um membro do grupo (administrador)",
      security: authAndCsrfSecurity,
      parameters: [
        uuidPathParam("groupId", "UUID do grupo."),
        uuidPathParam("memberId", "UUID do registro de membro do grupo."),
      ],
      responses: {
        204: noContentResponse("Membro removido do grupo com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/groups/{groupId}/contributions": {
    post: {
      operationId: "createGroupContribution",
      tags: ["Grupos"],
      summary: "Registra contribuição para o grupo",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("groupId", "UUID do grupo.")],
      requestBody: jsonRequestBody(
        createGroupContributionSchema,
        "Dados da contribuição e conta de origem.",
      ),
      responses: {
        201: successResponse("Contribuição registrada com sucesso.", schemaRef("GroupContribution")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
    get: {
      operationId: "listGroupContributions",
      tags: ["Grupos"],
      summary: "Lista contribuições e estornos de um grupo",
      security: authSecurity,
      parameters: [
        uuidPathParam("groupId", "UUID do grupo."),
        ...paginationQueryParams(),
      ],
      responses: {
        200: paginatedResponse(
          "Contribuições do grupo listadas com sucesso.",
          schemaRef("GroupContribution"),
        ),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
};
