import { AUTH_COOKIE_NAMES } from "../../../modules/auth/presentation/security/auth-cookies.js";
import { schemaRef } from "./openapi-helpers.js";
import type { OpenApiDocument, OpenApiSchemaObject } from "./openapi-types.js";
import { accountsPaths } from "./paths/accounts.paths.js";
import { adminPaths } from "./paths/admin.paths.js";
import { authPaths } from "./paths/auth.paths.js";
import { budgetsPaths } from "./paths/budgets.paths.js";
import { categoriesPaths } from "./paths/categories.paths.js";
import { dashboardPaths } from "./paths/dashboard.paths.js";
import { friendshipsPaths } from "./paths/friendships.paths.js";
import { goalsPaths } from "./paths/goals.paths.js";
import { groupsPaths } from "./paths/groups.paths.js";
import { notificationsPaths } from "./paths/notifications.paths.js";
import { recurringTransactionsPaths } from "./paths/recurring-transactions.paths.js";
import { systemPaths } from "./paths/system.paths.js";
import { transactionsPaths } from "./paths/transactions.paths.js";
import { usersPaths } from "./paths/users.paths.js";

function nullableString(): OpenApiSchemaObject {
  return { type: ["string", "null"] };
}

function nullableNumber(): OpenApiSchemaObject {
  return { type: ["number", "null"] };
}

function buildComponentSchemas(): Record<string, OpenApiSchemaObject> {
  return {
    ErrorResponse: {
      type: "object",
      required: ["status", "message"],
      properties: {
        status: { type: "integer" },
        message: { type: "string" },
        code: { type: "string" },
        details: {},
        requestId: { type: "string" },
      },
    },
    PaginationMeta: {
      type: "object",
      required: ["page", "pageSize", "total", "totalPages"],
      properties: {
        page: { type: "integer", minimum: 1 },
        pageSize: { type: "integer", minimum: 1 },
        total: { type: "integer", minimum: 0 },
        totalPages: { type: "integer", minimum: 0 },
      },
    },
    AuthUser: {
      type: "object",
      required: ["id", "name", "email", "role"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        username: nullableString(),
        email: { type: "string", format: "email" },
        role: { type: "string" },
        profileImageUrl: nullableString(),
      },
    },
    UserProfile: {
      type: "object",
      required: ["id", "name", "email", "role", "isActive"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        username: nullableString(),
        email: { type: "string", format: "email" },
        role: { type: "string" },
        isActive: { type: "boolean" },
        allowFriendRequests: { type: "boolean" },
        allowGroupInvites: { type: "boolean" },
        mfaEnabled: { type: "boolean" },
        profileImageUrl: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    UserOnboarding: {
      type: "object",
      required: [
        "primaryGoals",
        "welcomeCompletedAt",
        "tourCompletedAt",
        "checklistDismissedAt",
        "completedAt",
        "isVeteranUser",
        "shouldShowWelcome",
        "shouldShowChecklist",
        "completedCount",
        "totalCount",
        "progressPercent",
        "steps",
      ],
      properties: {
        primaryGoals: {
          type: "array",
          items: {
            type: "string",
            enum: ["CONTROL_SPENDING", "TRACK_FIXED_BILLS", "SAVE_FOR_GOAL", "SHARED_GROUPS"],
          },
        },
        welcomeCompletedAt: nullableString(),
        tourCompletedAt: nullableString(),
        checklistDismissedAt: nullableString(),
        completedAt: nullableString(),
        isVeteranUser: { type: "boolean" },
        shouldShowWelcome: { type: "boolean" },
        shouldShowChecklist: { type: "boolean" },
        completedCount: { type: "integer", minimum: 0 },
        totalCount: { type: "integer", minimum: 1 },
        progressPercent: { type: "integer", minimum: 0, maximum: 100 },
        steps: {
          type: "array",
          items: {
            type: "object",
            required: [
              "key",
              "title",
              "description",
              "actionLabel",
              "actionHref",
              "completed",
              "highlighted",
            ],
            properties: {
              key: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              actionLabel: { type: "string" },
              actionHref: { type: "string" },
              completed: { type: "boolean" },
              highlighted: { type: "boolean" },
            },
          },
        },
      },
    },
    Account: {
      type: "object",
      required: ["id", "name", "type", "balance", "status"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        type: { type: "string" },
        institution: nullableString(),
        balance: { type: "number" },
        status: { type: "string" },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    Category: {
      type: "object",
      required: ["id", "name", "type", "status"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        color: nullableString(),
        icon: nullableString(),
        status: { type: "string" },
        isDefault: { type: "boolean" },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    Transaction: {
      type: "object",
      required: ["id", "accountId", "description", "amount", "type", "status", "transactionDate"],
      properties: {
        id: { type: "string", format: "uuid" },
        accountId: { type: "string", format: "uuid" },
        categoryId: nullableString(),
        recurringTransactionId: nullableString(),
        recurrenceOccurrenceDate: nullableString(),
        description: { type: "string" },
        amount: { type: "number" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        status: { type: "string" },
        transactionDate: { type: "string", format: "date-time" },
        notes: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    RecurringTransaction: {
      type: "object",
      required: ["id", "accountId", "name", "amount", "type", "frequency", "interval", "startDate", "nextRunDate", "status"],
      properties: {
        id: { type: "string", format: "uuid" },
        accountId: nullableString(),
        categoryId: nullableString(),
        name: { type: "string" },
        description: nullableString(),
        amount: { type: "number" },
        type: { type: "string", enum: ["INCOME", "EXPENSE"] },
        frequency: { type: "string", enum: ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] },
        interval: { type: "integer", minimum: 1 },
        status: { type: "string", enum: ["ACTIVE", "INACTIVE", "CLOSED"] },
        startDate: { type: "string", format: "date" },
        endDate: nullableString(),
        nextRunDate: { type: "string", format: "date" },
        pendingOccurrenceDate: nullableString(),
        inactivatedAt: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    ProcessRecurringTransactionNowResult: {
      type: "object",
      required: ["recurringTransaction", "transaction"],
      properties: {
        recurringTransaction: schemaRef("RecurringTransaction"),
        transaction: schemaRef("Transaction"),
      },
    },
    Budget: {
      type: "object",
      required: ["id", "categoryId", "year", "month", "limitAmount", "spentAmount", "alertStatus"],
      properties: {
        id: { type: "string", format: "uuid" },
        categoryId: { type: "string", format: "uuid" },
        year: { type: "integer" },
        month: { type: "integer" },
        limitAmount: { type: "number" },
        spentAmount: { type: "number" },
        remainingAmount: { type: "number" },
        usagePercentage: { type: "number" },
        alertStatus: { type: "string" },
        notes: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    Dashboard: {
      type: "object",
      required: [
        "competence",
        "monthsWindow",
        "consolidatedBalance",
        "monthlyCashFlow",
        "expensesByCategory",
        "cashFlowSeries",
        "budgetAlerts",
        "recentTransactions",
      ],
      properties: {
        competence: { type: "string", example: "2026-12" },
        monthsWindow: { type: "integer", minimum: 3, maximum: 12 },
        consolidatedBalance: {
          type: "object",
          properties: {
            totalBalance: { type: "number" },
            activeAccountsCount: { type: "integer" },
          },
        },
        monthlyCashFlow: {
          type: "object",
          properties: {
            income: { type: "number" },
            expense: { type: "number" },
            netBalance: { type: "number" },
          },
        },
        expensesByCategory: {
          type: "array",
          items: { type: "object" },
        },
        cashFlowSeries: {
          type: "array",
          items: { type: "object" },
        },
        budgetAlerts: {
          type: "array",
          items: { type: "object" },
        },
        recentTransactions: {
          type: "array",
          items: { type: "object" },
        },
      },
    },
    Goal: {
      type: "object",
      required: ["id", "name", "targetAmount", "currentAmount", "status"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        targetAmount: { type: "number" },
        currentAmount: { type: "number" },
        targetDate: nullableString(),
        completedAt: nullableString(),
        status: { type: "string" },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    GoalContribution: {
      type: "object",
      required: ["id", "goalId", "amount", "kind", "contributedAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        goalId: { type: "string", format: "uuid" },
        accountId: nullableString(),
        transactionId: nullableString(),
        reversedContributionId: nullableString(),
        kind: { type: "string", enum: ["CONTRIBUTION", "REVERSAL"] },
        amount: { type: "number" },
        contributedAt: { type: "string", format: "date-time" },
        createdAt: { type: "string", format: "date-time" },
      },
    },
    FriendshipUserSummary: {
      type: "object",
      required: ["id", "name"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        username: nullableString(),
        email: nullableString(),
        profileImageUrl: nullableString(),
      },
    },
    Friendship: {
      type: "object",
      required: ["id", "status", "requesterId", "addresseeId"],
      properties: {
        id: { type: "string", format: "uuid" },
        requesterId: { type: "string", format: "uuid" },
        addresseeId: { type: "string", format: "uuid" },
        status: { type: "string" },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    GroupMember: {
      type: "object",
      required: ["id", "groupId", "userId", "role", "status"],
      properties: {
        id: { type: "string", format: "uuid" },
        groupId: { type: "string", format: "uuid" },
        userId: { type: "string", format: "uuid" },
        role: { type: "string" },
        status: { type: "string" },
        totalContributed: nullableNumber(),
      },
    },
    Group: {
      type: "object",
      required: ["id", "name", "amount", "status"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        description: nullableString(),
        targetAmount: nullableNumber(),
        amount: { type: "number" },
        status: { type: "string" },
        targetDate: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    GroupContribution: {
      type: "object",
      required: ["id", "groupId", "userId", "amount", "kind", "contributedAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        groupId: { type: "string", format: "uuid" },
        userId: { type: "string", format: "uuid" },
        accountId: nullableString(),
        transactionId: nullableString(),
        reversedContributionId: nullableString(),
        kind: { type: "string", enum: ["CONTRIBUTION", "REVERSAL"] },
        amount: { type: "number" },
        contributedAt: { type: "string", format: "date-time" },
        createdAt: { type: "string", format: "date-time" },
      },
    },
    Notification: {
      type: "object",
      required: ["id", "userId", "category", "type", "title", "message", "actionResolved", "createdAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        userId: { type: "string", format: "uuid" },
        category: { type: "string", enum: ["SOCIAL", "GOALS_GROUPS", "FINANCE", "SECURITY"] },
        type: { type: "string" },
        title: { type: "string" },
        message: { type: "string" },
        actionUrl: nullableString(),
        actionType: nullableString(),
        actionEntityId: nullableString(),
        actionResolved: { type: "boolean" },
        metadata: { type: ["object", "null"] },
        dedupeKey: nullableString(),
        readAt: nullableString(),
        createdAt: { type: "string", format: "date-time" },
      },
    },
    NotificationPreferences: {
      type: "object",
      required: ["socialEnabled", "goalsGroupsEnabled", "financeEnabled", "securityEnabled", "soundEnabled", "updatedAt"],
      properties: {
        socialEnabled: { type: "boolean" },
        goalsGroupsEnabled: { type: "boolean" },
        financeEnabled: { type: "boolean" },
        securityEnabled: { type: "boolean" },
        soundEnabled: { type: "boolean" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    AdminUserSummary: {
      type: "object",
      required: ["id", "username", "name", "email"],
      properties: {
        id: { type: "string", format: "uuid" },
        username: { type: "string" },
        name: { type: "string" },
        email: { type: "string", format: "email" },
      },
    },
    AdminOverview: {
      type: "object",
      required: ["users", "access", "health", "categories"],
      properties: {
        users: {
          type: "object",
          required: ["total", "active", "inactiveSelf", "suspendedByAdmin", "newLast7Days", "newLast30Days", "onboardingCompletedCount"],
          properties: {
            total: { type: "integer" },
            active: { type: "integer" },
            inactiveSelf: { type: "integer" },
            suspendedByAdmin: { type: "integer" },
            newLast7Days: { type: "integer" },
            newLast30Days: { type: "integer" },
            onboardingCompletedCount: { type: "integer" },
          },
        },
        access: {
          type: "object",
          required: ["inviteOnlyEnabled", "pendingInvites", "usedInvites", "expiredPendingInvites"],
          properties: {
            inviteOnlyEnabled: { type: "boolean" },
            pendingInvites: { type: "integer" },
            usedInvites: { type: "integer" },
            expiredPendingInvites: { type: "integer" },
          },
        },
        health: {
          type: "object",
          required: ["openFailuresTotal", "openFailuresLast24h", "openFailuresBySource", "failingRecurringRulesCount", "activeRecurringRulesCount"],
          properties: {
            openFailuresTotal: { type: "integer" },
            openFailuresLast24h: { type: "integer" },
            openFailuresBySource: {
              type: "object",
              properties: {
                EMAIL: { type: "integer" },
                NOTIFICATION: { type: "integer" },
                RECURRING_PROCESSING: { type: "integer" },
                ACCOUNT_PURGE: { type: "integer" },
              },
            },
            failingRecurringRulesCount: { type: "integer" },
            activeRecurringRulesCount: { type: "integer" },
          },
        },
        categories: {
          type: "object",
          required: ["defaultTotal", "defaultActive"],
          properties: {
            defaultTotal: { type: "integer" },
            defaultActive: { type: "integer" },
          },
        },
      },
    },
    AdminSettings: {
      type: "object",
      required: ["inviteOnlyEnabled", "updatedAt"],
      properties: {
        inviteOnlyEnabled: { type: "boolean" },
        updatedAt: nullableString(),
      },
    },
    AdminCreatedInvite: {
      type: "object",
      required: ["id", "email", "status", "expiresAt", "createdAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        email: { type: "string", format: "email" },
        status: { type: "string", enum: ["PENDING", "USED", "REVOKED"] },
        expiresAt: { type: "string", format: "date-time" },
        createdAt: { type: "string", format: "date-time" },
      },
    },
    AdminInvite: {
      type: "object",
      required: ["id", "email", "status", "effectiveStatus", "expiresAt", "createdAt", "updatedAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        email: { type: "string", format: "email" },
        status: { type: "string" },
        effectiveStatus: { type: "string", enum: ["PENDING", "USED", "REVOKED", "EXPIRED"] },
        expiresAt: { type: "string", format: "date-time" },
        usedAt: nullableString(),
        revokedAt: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
        invitedBy: { anyOf: [schemaRef("AdminUserSummary"), { type: "null" }] },
        usedBy: { anyOf: [schemaRef("AdminUserSummary"), { type: "null" }] },
      },
    },
    AdminUserListItem: {
      type: "object",
      required: ["id", "username", "name", "email", "phone", "role", "status", "capabilities", "createdAt", "updatedAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        username: { type: "string" },
        name: { type: "string" },
        email: { type: "string", format: "email" },
        phone: { type: "string" },
        role: { type: "string", enum: ["USER", "ADMIN"] },
        status: { type: "string", enum: ["ACTIVE", "INACTIVE"] },
        capabilities: { type: "array", items: { type: "string" } },
        deactivatedByType: nullableString(),
        deactivationReason: nullableString(),
        inactivatedAt: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    AdminUserDetail: {
      type: "object",
      required: ["id", "username", "name", "email", "phone", "role", "status", "capabilities", "activeSessionsCount", "counts", "createdAt", "updatedAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        username: { type: "string" },
        name: { type: "string" },
        email: { type: "string", format: "email" },
        phone: { type: "string" },
        role: { type: "string", enum: ["USER", "ADMIN"] },
        status: { type: "string", enum: ["ACTIVE", "INACTIVE"] },
        capabilities: { type: "array", items: { type: "string" } },
        deactivatedByType: nullableString(),
        deactivationReason: nullableString(),
        inactivatedAt: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
        profileImage: {
          anyOf: [
            {
              type: "object",
              required: ["url", "expiresAt"],
              properties: {
                url: { type: "string", format: "uri" },
                expiresAt: { type: "string", format: "date-time" },
              },
            },
            { type: "null" },
          ],
        },
        deactivatedBy: { anyOf: [schemaRef("AdminUserSummary"), { type: "null" }] },
        onboardingCompletedAt: nullableString(),
        activeSessionsCount: { type: "integer" },
        counts: {
          type: "object",
          required: ["accounts", "transactions", "recurringTransactions"],
          properties: {
            accounts: { type: "integer" },
            transactions: { type: "integer" },
            recurringTransactions: { type: "integer" },
          },
        },
      },
    },
    AdminOperationalFailure: {
      type: "object",
      required: ["id", "source", "severity", "operation", "errorMessage", "createdAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        source: { type: "string", enum: ["EMAIL", "NOTIFICATION", "RECURRING_PROCESSING", "ACCOUNT_PURGE"] },
        severity: { type: "string", enum: ["WARNING", "ERROR"] },
        operation: { type: "string" },
        userId: nullableString(),
        entityType: nullableString(),
        entityId: nullableString(),
        errorCode: nullableString(),
        errorMessage: { type: "string" },
        metadata: { type: ["object", "null"] },
        resolvedAt: nullableString(),
        resolvedByUserId: nullableString(),
        resolutionNote: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        user: { anyOf: [schemaRef("AdminUserSummary"), { type: "null" }] },
        resolvedBy: { anyOf: [schemaRef("AdminUserSummary"), { type: "null" }] },
      },
    },
    AdminRecurringHealth: {
      type: "object",
      required: ["id", "name", "frequency", "interval", "status", "nextRunDate", "consecutiveFailures", "user"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        frequency: { type: "string" },
        interval: { type: "integer" },
        status: { type: "string" },
        nextRunDate: { type: "string", format: "date" },
        lastProcessedAt: nullableString(),
        lastErrorAt: nullableString(),
        lastErrorMessage: nullableString(),
        consecutiveFailures: { type: "integer" },
        user: schemaRef("AdminUserSummary"),
      },
    },
    AdminDefaultCategory: {
      type: "object",
      required: ["id", "name", "isDefault", "status", "transactionsCount", "createdAt", "updatedAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        color: nullableString(),
        icon: nullableString(),
        isDefault: { type: "boolean" },
        status: { type: "string", enum: ["ACTIVE", "INACTIVE"] },
        transactionsCount: { type: "integer" },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
    AdminAuditLog: {
      type: "object",
      required: ["id", "action", "targetType", "createdAt"],
      properties: {
        id: { type: "string", format: "uuid" },
        actorUserId: nullableString(),
        action: { type: "string" },
        targetType: { type: "string" },
        targetId: nullableString(),
        reason: nullableString(),
        metadata: { type: ["object", "null"] },
        ipAddress: nullableString(),
        createdAt: { type: "string", format: "date-time" },
        actor: { anyOf: [schemaRef("AdminUserSummary"), { type: "null" }] },
      },
    },
  };
}

/** Constrói a especificação completa OpenAPI 3.1 da API Minha Carteira. */
export function buildOpenApiDocument(): OpenApiDocument {
  return {
    openapi: "3.1.0",
    info: {
      title: "Minha Carteira API",
      version: "1.0.0",
      description:
        "Documentação interativa dos endpoints REST da API Minha Carteira (autenticação por cookies HttpOnly e proteção CSRF via cabeçalho x-csrf-token).",
    },
    servers: [
      {
        url: "/",
        description: "Servidor atual da aplicação",
      },
    ],
    tags: [
      { name: "Sistema", description: "Verificação de integridade e disponibilidade do serviço." },
      { name: "Autenticação", description: "Fluxos de login, cookies de sessão, CSRF, MFA e recuperação de conta." },
      { name: "Usuários", description: "Perfil do usuário autenticado, foto de perfil e ciclo de vida da conta." },
      { name: "Contas", description: "Gestão de contas financeiras e saldos." },
      { name: "Categorias", description: "Categorias de receitas e despesas." },
      { name: "Transações", description: "Lançamentos financeiros, confirmações e estorno de vínculos." },
      { name: "Transações Recorrentes", description: "Regras automáticas e recorrentes de lançamentos." },
      { name: "Orçamentos", description: "Limites mensais por categoria e alertas de consumo." },
      { name: "Dashboard", description: "Visão consolidada de métricas, séries temporais e alertas." },
      { name: "Metas", description: "Metas financeiras individuais, contribuições e estornos." },
      { name: "Amizades", description: "Rede de amizades e solicitações entre usuários." },
      { name: "Grupos", description: "Grupos financeiros compartilhados, convites, membros e contribuições." },
      { name: "Notificações", description: "Central de notificações in-app e preferências por categoria." },
      { name: "Admin", description: "Operação administrativa, observabilidade de falhas, convites, usuários e categorias padrão." },
    ],
    paths: {
      ...systemPaths,
      ...authPaths,
      ...usersPaths,
      ...accountsPaths,
      ...categoriesPaths,
      ...transactionsPaths,
      ...recurringTransactionsPaths,
      ...budgetsPaths,
      ...dashboardPaths,
      ...goalsPaths,
      ...friendshipsPaths,
      ...groupsPaths,
      ...notificationsPaths,
      ...adminPaths,
    },
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: AUTH_COOKIE_NAMES.access,
          description: "Cookie HttpOnly com JWT de acesso autenticado.",
        },
        csrfHeader: {
          type: "apiKey",
          in: "header",
          name: "x-csrf-token",
          description:
            "Token CSRF obtido em GET /api/v1/auth/csrf para requisições mutáveis (POST, PUT, PATCH, DELETE).",
        },
      },
      schemas: buildComponentSchemas(),
    },
  };
}
