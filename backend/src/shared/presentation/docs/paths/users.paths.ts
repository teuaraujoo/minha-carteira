import {
  updateUserOnboardingSchema,
  updateUserProfileSchema,
} from "../../../../modules/users/presentation/schemas/users.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  jsonRequestBody,
  noContentResponse,
  schemaRef,
  standardErrorResponses,
  successResponse,
  uuidPathParam,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const usersPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/users/me": {
    get: {
      operationId: "getCurrentUserProfile",
      tags: ["Usuários"],
      summary: "Obtém o perfil do usuário autenticado",
      description:
        "Retorna os dados do perfil autenticado, incluindo `hasPassword` e provedores sociais vinculados (`authProviders`).",
      security: authSecurity,
      responses: {
        200: successResponse("Perfil retornado com sucesso.", schemaRef("UserProfile")),
        ...standardErrorResponses([401, 404]),
      },
    },
    patch: {
      operationId: "updateCurrentUserProfile",
      tags: ["Usuários"],
      summary: "Atualiza o perfil do usuário autenticado",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(updateUserProfileSchema, "Campos de atualização do perfil."),
      responses: {
        200: successResponse("Perfil atualizado com sucesso.", schemaRef("UserProfile")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/users/me/onboarding": {
    get: {
      operationId: "getCurrentUserOnboarding",
      tags: ["Usuários"],
      summary: "Obtém o estado personalizado de onboarding e checklist do usuário",
      description:
        "Calcula em tempo real o progresso dos 5 passos do guia inicial com proteção para contas antigas (`isVeteranUser`).",
      security: authSecurity,
      responses: {
        200: successResponse(
          "Estado de onboarding retornado com sucesso.",
          schemaRef("UserOnboarding"),
        ),
        ...standardErrorResponses([401]),
      },
    },
    patch: {
      operationId: "updateCurrentUserOnboarding",
      tags: ["Usuários"],
      summary: "Atualiza objetivos, conclusão de boas-vindas/tour ou visibilidade do checklist",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(
        updateUserOnboardingSchema,
        "Campos de atualização do onboarding do usuário.",
      ),
      responses: {
        200: successResponse(
          "Estado de onboarding atualizado com sucesso.",
          schemaRef("UserOnboarding"),
        ),
        ...standardErrorResponses([400, 401, 403]),
      },
    },
  },
  "/api/v1/users/me/profile-image": {
    post: {
      operationId: "uploadCurrentUserProfileImage",
      tags: ["Usuários"],
      summary: "Envia foto de perfil do usuário autenticado",
      description: "Recebe arquivo de imagem via multipart/form-data no campo `profileImage`.",
      security: authAndCsrfSecurity,
      requestBody: {
        required: true,
        description: "Arquivo de imagem de perfil (JPEG, PNG ou WEBP).",
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["profileImage"],
              properties: {
                profileImage: {
                  type: "string",
                  format: "binary",
                  description: "Arquivo de imagem enviado no campo `profileImage`.",
                },
              },
            },
          },
        },
      },
      responses: {
        200: successResponse("Imagem de perfil atualizada com sucesso.", schemaRef("UserProfile")),
        ...standardErrorResponses([400, 401, 403, 404, 413]),
      },
    },
  },
  "/api/v1/users/me/deactivate": {
    post: {
      operationId: "deactivateCurrentUser",
      tags: ["Usuários"],
      summary: "Desativa a conta do usuário autenticado",
      description:
        "Marca a conta como inativa, revoga todas as sessões ativas e remove os cookies HttpOnly de autenticação.",
      security: authAndCsrfSecurity,
      responses: {
        204: noContentResponse("Conta desativada e cookies de sessão removidos com sucesso."),
        ...standardErrorResponses([401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/users/{userId}/reactivate": {
    post: {
      operationId: "reactivateUserByAdmin",
      tags: ["Usuários"],
      summary: "Reativa uma conta de usuário (uso administrativo)",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("userId", "UUID do usuário a ser reativado.")],
      responses: {
        204: noContentResponse("Usuário reativado com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
};
