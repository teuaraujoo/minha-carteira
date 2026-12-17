import {
  searchUsersQuerySchema,
  sendFriendshipRequestSchema,
} from "../../../../modules/friendships/presentation/schemas/friendship.schemas.js";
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

export const friendshipsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/friendships/users/search": {
    get: {
      operationId: "searchUsersForFriendship",
      tags: ["Amizades"],
      summary: "Busca usuários para convite de amizade",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(searchUsersQuerySchema, {
          q: "Termo de busca (nome, username ou e-mail).",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse("Usuários encontrados.", schemaRef("FriendshipUserSummary")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/friendships": {
    get: {
      operationId: "listFriendships",
      tags: ["Amizades"],
      summary: "Lista amizades aceitas do usuário",
      security: authSecurity,
      parameters: paginationQueryParams(),
      responses: {
        200: paginatedResponse("Amizades listadas com sucesso.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401]),
      },
    },
    post: {
      operationId: "sendFriendshipRequest",
      tags: ["Amizades"],
      summary: "Envia solicitação de amizade",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(
        sendFriendshipRequestSchema,
        "Identificador do destinatário da solicitação.",
      ),
      responses: {
        201: successResponse("Solicitação de amizade enviada.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/friendships/requests/received": {
    get: {
      operationId: "listReceivedFriendshipRequests",
      tags: ["Amizades"],
      summary: "Lista solicitações de amizade recebidas",
      security: authSecurity,
      parameters: paginationQueryParams(),
      responses: {
        200: paginatedResponse("Solicitações recebidas listadas.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/friendships/requests/sent": {
    get: {
      operationId: "listSentFriendshipRequests",
      tags: ["Amizades"],
      summary: "Lista solicitações de amizade enviadas",
      security: authSecurity,
      parameters: paginationQueryParams(),
      responses: {
        200: paginatedResponse("Solicitações enviadas listadas.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/friendships/blocked": {
    get: {
      operationId: "listBlockedFriendships",
      tags: ["Amizades"],
      summary: "Lista usuários bloqueados",
      security: authSecurity,
      parameters: paginationQueryParams(),
      responses: {
        200: paginatedResponse("Bloqueios listados com sucesso.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/friendships/{friendshipId}/accept": {
    patch: {
      operationId: "acceptFriendshipRequest",
      tags: ["Amizades"],
      summary: "Aceita uma solicitação de amizade recebida",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("friendshipId", "UUID da relação de amizade.")],
      responses: {
        200: successResponse("Solicitação aceita com sucesso.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/friendships/{friendshipId}/decline": {
    patch: {
      operationId: "declineFriendshipRequest",
      tags: ["Amizades"],
      summary: "Recusa uma solicitação de amizade recebida",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("friendshipId", "UUID da relação de amizade.")],
      responses: {
        200: successResponse("Solicitação recusada.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/friendships/{friendshipId}/block": {
    patch: {
      operationId: "blockUserByFriendship",
      tags: ["Amizades"],
      summary: "Bloqueia um usuário a partir da relação de amizade",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("friendshipId", "UUID da relação de amizade.")],
      responses: {
        200: successResponse("Usuário bloqueado com sucesso.", schemaRef("Friendship")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/friendships/{friendshipId}": {
    delete: {
      operationId: "removeFriendship",
      tags: ["Amizades"],
      summary: "Remove amizade ou cancela solicitação enviada",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("friendshipId", "UUID da relação de amizade.")],
      responses: {
        204: noContentResponse("Amizade removida com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
};
