import {
  confirmAccountReactivationSchema,
  confirmPasswordResetSchema,
  createAccessInviteSchema,
  identifyEmailSchema,
  loginSchema,
  requestAccountReactivationSchema,
  requestMfaSchema,
  requestPasswordResetSchema,
  validateMfaSchema,
} from "../../../../modules/auth/presentation/schemas/auth.schemas.js";
import { createOAuthUserSchema } from "../../../../modules/users/presentation/schemas/users.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  csrfSecurity,
  jsonContent,
  jsonRequestBody,
  noContentResponse,
  publicSecurity,
  schemaRef,
  standardErrorResponses,
  successResponse,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const authPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/auth/csrf": {
    get: {
      operationId: "getAuthCsrfToken",
      tags: ["Autenticação"],
      summary: "Emite token CSRF e define cookie de proteção",
      description:
        "Gera um token CSRF em cookie HttpOnly/SameSite compatível e retorna o valor para envio no cabeçalho x-csrf-token.",
      security: publicSecurity,
      responses: {
        200: successResponse("Token CSRF emitido com sucesso.", {
          type: "object",
          required: ["csrfToken"],
          properties: {
            csrfToken: { type: "string" },
          },
        }),
        ...standardErrorResponses([403, 429]),
      },
    },
  },
  "/api/v1/auth/access-policy": {
    get: {
      operationId: "getPublicAuthAccessPolicy",
      tags: ["Autenticação"],
      summary: "Consulta a política pública de acesso da autenticação",
      description:
        "Informa se o modo de acesso somente para convidados (`inviteOnlyEnabled`) está ativo no servidor para parametrizar os métodos exibidos na tela de login.",
      security: publicSecurity,
      responses: {
        200: successResponse("Política pública de acesso retornada com sucesso.", {
          type: "object",
          required: ["inviteOnlyEnabled"],
          properties: {
            inviteOnlyEnabled: { type: "boolean" },
          },
        }),
        ...standardErrorResponses([429]),
      },
    },
  },
  "/api/v1/auth/register": {
    post: {
      operationId: "registerUser",
      tags: ["Autenticação"],
      summary: "Cadastra um novo usuário",
      description:
        "Cria uma conta de usuário e inicia sessão ou fluxo de verificação. A senha é opcional exclusivamente quando houver cookie de onboarding OAuth ativo para o mesmo e-mail.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(createOAuthUserSchema, "Dados de cadastro do usuário."),
      responses: {
        201: successResponse("Usuário cadastrado com sucesso.", schemaRef("AuthUser")),
        ...standardErrorResponses([400, 403, 409, 429]),
      },
    },
  },
  "/api/v1/auth/identify": {
    post: {
      operationId: "identifyAuthEmail",
      tags: ["Autenticação"],
      summary: "Identifica conta pelo e-mail",
      description:
        "Verifica se o e-mail possui conta associada (retornando `hasPassword` e `authProviders` quando cadastrado) e informa o fluxo de autenticação aplicável. Para contas inativas, retorna 403 com details `{ reason: \"ACCOUNT_INACTIVE\", inactivatedAt }`. Quando o modo somente convidados estiver ativo, e-mails sem convite válido retornam 403 com details `{ reason: \"INVITE_ONLY\" | \"INVITE_EXPIRED\" }`.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(identifyEmailSchema, "E-mail para identificação."),
      responses: {
        200: successResponse("Identificação realizada.", {
          type: "object",
          properties: {
            isRegistered: { type: "boolean" },
            hasPassword: { type: "boolean" },
            authProviders: {
              type: "array",
              items: { type: "string", enum: ["GOOGLE"] },
            },
            sent: { type: "boolean" },
            challengeId: { type: "string", format: "uuid" },
            nextAttemptAt: { type: "string", format: "date-time" },
          },
        }),
        ...standardErrorResponses([400, 403, 429]),
      },
    },
  },
  "/api/v1/auth/login": {
    post: {
      operationId: "loginWithPassword",
      tags: ["Autenticação"],
      summary: "Autentica usuário com e-mail e senha",
      description: "Valida credenciais e define cookies de sessão ou retorna desafio MFA quando ativo.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(loginSchema, "Credenciais de login."),
      responses: {
        200: successResponse("Login processado com sucesso.", {
          type: "object",
          properties: {
            authenticated: { type: "boolean" },
            mfaRequired: { type: "boolean" },
            user: schemaRef("AuthUser"),
          },
        }),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/auth/refresh": {
    post: {
      operationId: "refreshAuthSession",
      tags: ["Autenticação"],
      summary: "Renova tokens de sessão via refresh cookie",
      description: "Rotaciona o token de acesso usando o cookie de refresh válido.",
      security: csrfSecurity,
      responses: {
        204: noContentResponse("Sessão renovada e novos cookies definidos."),
        ...standardErrorResponses([401, 403, 429]),
      },
    },
  },
  "/api/v1/auth/logout": {
    post: {
      operationId: "logoutAuthSession",
      tags: ["Autenticação"],
      summary: "Encerra a sessão autenticada",
      description: "Revoga a sessão atual e remove os cookies de autenticação.",
      security: csrfSecurity,
      responses: {
        204: noContentResponse("Sessão encerrada com sucesso."),
        ...standardErrorResponses([403, 429]),
      },
    },
  },
  "/api/v1/auth/password-reset": {
    post: {
      operationId: "requestPasswordReset",
      tags: ["Autenticação"],
      summary: "Solicita redefinição de senha",
      description: "Envia instrução de redefinição para o e-mail informado, sem revelar se a conta existe.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(requestPasswordResetSchema, "E-mail para redefinição de senha."),
      responses: {
        202: successResponse("Solicitação de redefinição aceita.", {
          type: "object",
          properties: {
            message: { type: "string" },
          },
        }),
        ...standardErrorResponses([400, 403, 429]),
      },
    },
  },
  "/api/v1/auth/password-reset/confirm": {
    post: {
      operationId: "confirmPasswordReset",
      tags: ["Autenticação"],
      summary: "Confirma redefinição de senha com token",
      description: "Atualiza a senha do usuário usando o token de redefinição recebido. Bloqueia a redefinição quando a nova senha coincide com a senha atual.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(confirmPasswordResetSchema, "Token e nova senha."),
      responses: {
        204: noContentResponse("Senha redefinida com sucesso."),
        ...standardErrorResponses([400, 403, 429]),
      },
    },
  },
  "/api/v1/auth/account-reactivation": {
    post: {
      operationId: "requestAccountReactivation",
      tags: ["Autenticação"],
      summary: "Solicita reativação de conta desativada",
      description: "Dispara e-mail com token de reativação quando aplicável.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(requestAccountReactivationSchema, "E-mail da conta desativada."),
      responses: {
        202: successResponse("Solicitação de reativação aceita.", {
          type: "object",
          properties: {
            message: { type: "string" },
          },
        }),
        ...standardErrorResponses([400, 403, 429]),
      },
    },
  },
  "/api/v1/auth/account-reactivation/confirm": {
    post: {
      operationId: "confirmAccountReactivation",
      tags: ["Autenticação"],
      summary: "Confirma reativação de conta",
      description: "Reativa a conta do usuário mediante token válido de reativação.",
      security: csrfSecurity,
      requestBody: jsonRequestBody(confirmAccountReactivationSchema, "Token de reativação de conta."),
      responses: {
        204: noContentResponse("Conta reativada com sucesso."),
        ...standardErrorResponses([400, 403, 409, 429]),
      },
    },
  },
  "/api/v1/auth/me": {
    get: {
      operationId: "getAuthenticatedAuthUser",
      tags: ["Autenticação"],
      summary: "Retorna contexto básico do usuário autenticado",
      description: "Consulta identificadores da sessão e papel (`role`) do usuário autenticado pelos cookies da requisição.",
      security: authSecurity,
      responses: {
        200: successResponse("Sessão autenticada válida.", {
          type: "object",
          required: ["userId", "sessionId", "role"],
          properties: {
            userId: { type: "string", format: "uuid" },
            sessionId: { type: "string", format: "uuid" },
            role: { type: "string", enum: ["USER", "ADMIN"] },
          },
        }),
        ...standardErrorResponses([401, 429]),
      },
    },
  },
  "/api/v1/auth/onboarding": {
    get: {
      operationId: "getAuthOnboardingState",
      tags: ["Autenticação"],
      summary: "Consulta estado do fluxo de onboarding",
      description: "Retorna metadados da sessão temporária de onboarding (MFA ou Google OAuth) quando presente em cookie.",
      security: publicSecurity,
      responses: {
        200: successResponse("Estado de onboarding retornado.", {
          type: "object",
          required: ["active"],
          properties: {
            active: { type: "boolean" },
            email: { type: ["string", "null"] },
            oauthProvider: { type: "string", enum: ["GOOGLE"] },
            suggestedName: { type: ["string", "null"] },
          },
        }),
        ...standardErrorResponses([401, 429]),
      },
    },
  },
  "/api/v1/auth/oauth/google/start": {
    get: {
      operationId: "startGoogleOAuth",
      tags: ["Autenticação"],
      summary: "Inicia o fluxo de login social com Google OAuth 2.0 (PKCE)",
      description:
        "Gera state, nonce e code_verifier assinados em cookie HttpOnly temporário e redireciona (302) para a tela de consentimento do Google.",
      security: publicSecurity,
      responses: {
        302: {
          description:
            "Redirecionamento para accounts.google.com ou para /login?oauthError=oauth_unavailable quando não configurado.",
        },
      },
    },
  },
  "/api/v1/auth/oauth/google/callback": {
    get: {
      operationId: "handleGoogleOAuthCallback",
      tags: ["Autenticação"],
      summary: "Conclui o callback do Google OAuth 2.0",
      description:
        "Valida state em tempo constante, troca authorization code por id_token com verificação RS256 via JWKS do Google e redireciona (302) para a aplicação autenticada, onboarding ou motivo de bloqueio.",
      security: publicSecurity,
      responses: {
        302: {
          description:
            "Redirecionamento seguro para /, /register, /reactivate-account ou /login com parâmetros de motivo/erro.",
        },
      },
    },
  },
  "/api/v1/auth/request-mfa": {
    post: {
      operationId: "requestMfaChallenge",
      tags: ["Autenticação"],
      summary: "Solicita envio de código MFA",
      description:
        "Gera e envia um novo código de verificação em duas etapas para o e-mail informado. Em modo somente convidados, novos e-mails sem convite válido recebem 403 (`INVITE_ONLY` / `INVITE_EXPIRED`).",
      security: csrfSecurity,
      requestBody: jsonRequestBody(requestMfaSchema, "Dados do desafio MFA."),
      responses: {
        200: successResponse("Código MFA enviado.", {
          type: "object",
          properties: {
            message: { type: "string" },
            expiresInSeconds: { type: "integer" },
          },
        }),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/auth/validate-mfa": {
    post: {
      operationId: "validateMfaChallenge",
      tags: ["Autenticação"],
      summary: "Valida código MFA e conclui autenticação",
      description:
        "Confirma o código MFA de 6 dígitos e define os cookies de sessão. No fluxo de pré-cadastro em modo somente convidados, valida convite pendente (`INVITE_ONLY` / `INVITE_EXPIRED`).",
      security: csrfSecurity,
      requestBody: jsonRequestBody(validateMfaSchema, "Código MFA e finalidade."),
      responses: {
        200: successResponse("Código MFA validado com sucesso.", schemaRef("AuthUser")),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/auth/invites": {
    post: {
      operationId: "sendAccessInvite",
      tags: ["Autenticação"],
      summary: "Envia convite de acesso exclusivo por e-mail (ADMIN)",
      description:
        "Restrito a administradores autenticados com token CSRF. Cria ou renova convite válido por 24 horas para o e-mail informado e envia link de acesso pelo Resend.",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createAccessInviteSchema, "E-mail do convidado."),
      responses: {
        201: successResponse("Convite de acesso emitido e enviado com sucesso.", {
          type: "object",
          required: ["id", "email", "status", "expiresAt", "createdAt"],
          properties: {
            id: { type: "string", format: "uuid" },
            email: { type: "string", format: "email" },
            status: { type: "string", enum: ["PENDING", "USED", "REVOKED"] },
            expiresAt: { type: "string", format: "date-time" },
            createdAt: { type: "string", format: "date-time" },
          },
        }),
        ...standardErrorResponses([400, 401, 403, 409]),
        502: {
          description: "Falha ao enviar o e-mail de convite pelo provedor.",
          content: jsonContent(schemaRef("ErrorResponse")),
        },
      },
    },
  },
};
