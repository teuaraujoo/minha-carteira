import { z } from "zod";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import {
  UserCapabilities,
  UserDeactivationSource,
  UserRoles,
  UserStatus,
} from "../../../users/domain/enums/users.enums.js";
import {
  ADMIN_DEFAULT_CATEGORY_ICON_SET,
  AdminAuditAction,
  AdminFailureResolvedFilter,
  AdminInviteStatusFilter,
} from "../../domain/enums/admin.enums.js";

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const dateBoundarySchema = z
  .string({ error: "A data deve ser um texto ISO válido." })
  .trim()
  .min(1, "A data informada é inválida.")
  .max(40, "A data informada é muito longa.")
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "A data deve estar em formato ISO válido.",
  );

export function parseAdminDateFilter(
  raw: string | undefined,
  boundary: "start" | "end",
): Date | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return new Date(
      boundary === "start" ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999Z`,
    );
  }
  return new Date(trimmed);
}

export const adminInviteIdParamSchema = z
  .object({
    inviteId: z.string().trim().uuid("ID do convite inválido."),
  })
  .strict();

export const adminUserIdParamSchema = z
  .object({
    userId: z.string().trim().uuid("ID do usuário inválido."),
  })
  .strict();

export const adminFailureIdParamSchema = z
  .object({
    failureId: z.string().trim().uuid("ID da falha operacional inválido."),
  })
  .strict();

export const adminCategoryIdParamSchema = z
  .object({
    categoryId: z.string().trim().uuid("ID da categoria inválido."),
  })
  .strict();

export const updateInviteOnlySettingSchema = z
  .object({
    enabled: z.boolean({ error: "O campo enabled deve ser booleano." }),
  })
  .strict();

export const adminCreateInviteSchema = z
  .object({
    email: z
      .string({ error: "O e-mail é obrigatório." })
      .trim()
      .toLowerCase()
      .email("Informe um e-mail válido.")
      .max(255, "O e-mail deve possuir no máximo 255 caracteres."),
  })
  .strict();

export const listAdminInvitesQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    status: z
      .enum(
        [
          AdminInviteStatusFilter.PENDING,
          AdminInviteStatusFilter.USED,
          AdminInviteStatusFilter.REVOKED,
          AdminInviteStatusFilter.EXPIRED,
        ] as const,
        { error: "Filtro de status de convite inválido." },
      )
      .optional(),
    search: z
      .string({ error: "O termo de busca deve ser um texto." })
      .trim()
      .max(120, "O termo de busca deve possuir no máximo 120 caracteres.")
      .optional(),
  })
  .strict();

export const listAdminUsersQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    search: z
      .string({ error: "O termo de busca deve ser um texto." })
      .trim()
      .max(120, "O termo de busca deve possuir no máximo 120 caracteres.")
      .optional(),
    status: z
      .enum([UserStatus.ACTIVE, UserStatus.INACTIVE] as const, {
        error: "Status de usuário inválido.",
      })
      .optional(),
    role: z
      .enum([UserRoles.USER, UserRoles.ADMIN] as const, {
        error: "Perfil de usuário inválido.",
      })
      .optional(),
    deactivatedByType: z
      .enum([UserDeactivationSource.SELF, UserDeactivationSource.ADMIN] as const, {
        error: "Origem da desativação inválida.",
      })
      .optional(),
    capability: z
      .enum([UserCapabilities.TELEGRAM_MESSAGES] as const, {
        error: "Capacidade de usuário inválida.",
      })
      .optional(),
  })
  .strict();

export const deactivateUserByAdminSchema = z
  .object({
    reason: z
      .union([
        z
          .string({ error: "O motivo deve ser um texto." })
          .trim()
          .max(300, "O motivo deve possuir no máximo 300 caracteres."),
        z.null(),
      ])
      .optional(),
  })
  .strict();

export const updateUserCapabilitiesSchema = z
  .object({
    capabilities: z
      .array(
        z.enum([UserCapabilities.TELEGRAM_MESSAGES] as const, {
          error: "Capacidade de usuário inválida.",
        }),
        { error: "O campo capabilities deve ser uma lista." },
      )
      .refine(
        (items) => new Set(items).size === items.length,
        "As capacidades não podem conter duplicatas.",
      ),
  })
  .strict();

export const listAdminFailuresQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    source: z
      .enum(
        [
          OperationalFailureSource.EMAIL,
          OperationalFailureSource.NOTIFICATION,
          OperationalFailureSource.RECURRING_PROCESSING,
          OperationalFailureSource.ACCOUNT_PURGE,
        ] as const,
        { error: "Origem da falha inválida." },
      )
      .optional(),
    severity: z
      .enum(
        [
          OperationalFailureSeverity.WARNING,
          OperationalFailureSeverity.ERROR,
        ] as const,
        { error: "Severidade da falha inválida." },
      )
      .optional(),
    resolved: z
      .enum(
        [
          AdminFailureResolvedFilter.OPEN,
          AdminFailureResolvedFilter.RESOLVED,
          AdminFailureResolvedFilter.ALL,
        ] as const,
        { error: "Filtro de resolução inválido." },
      )
      .optional(),
    userId: z.string().trim().uuid("ID do usuário inválido.").optional(),
    search: z
      .string({ error: "O termo de busca deve ser um texto." })
      .trim()
      .max(120, "O termo de busca deve possuir no máximo 120 caracteres.")
      .optional(),
    dateFrom: dateBoundarySchema.optional(),
    dateTo: dateBoundarySchema.optional(),
  })
  .strict();

export const resolveFailureSchema = z
  .object({
    note: z
      .union([
        z
          .string({ error: "A observação deve ser um texto." })
          .trim()
          .max(300, "A observação deve possuir no máximo 300 caracteres."),
        z.null(),
      ])
      .optional(),
  })
  .strict();

export const listAdminRecurringHealthQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    onlyFailing: z
      .enum(["true", "false"] as const, {
        error: "O parâmetro onlyFailing deve ser true ou false.",
      })
      .optional(),
    search: z
      .string({ error: "O termo de busca deve ser um texto." })
      .trim()
      .max(120, "O termo de busca deve possuir no máximo 120 caracteres.")
      .optional(),
  })
  .strict();

const defaultCategoryNameSchema = z
  .string({ error: "O nome da categoria é obrigatório." })
  .trim()
  .min(2, "O nome da categoria deve possuir pelo menos 2 caracteres.")
  .max(60, "O nome da categoria deve possuir no máximo 60 caracteres.");

const defaultCategoryColorSchema = z
  .union([
    z
      .string({ error: "A cor da categoria deve ser um texto." })
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, "A cor da categoria deve estar no formato hexadecimal #RRGGBB."),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value.toUpperCase();
  });

const defaultCategoryIconSchema = z
  .union([
    z
      .string({ error: "O ícone da categoria deve ser um texto." })
      .trim()
      .toLowerCase()
      .max(40, "O ícone da categoria deve possuir no máximo 40 caracteres.")
      .refine(
        (value) => value === "" || ADMIN_DEFAULT_CATEGORY_ICON_SET.has(value),
        "O ícone informado não pertence ao catálogo oficial de categorias.",
      ),
    z.null(),
  ])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

export const listDefaultCategoriesQuerySchema = z
  .object({
    status: z
      .enum([CategoryStatus.ACTIVE, CategoryStatus.INACTIVE] as const, {
        error: "Status de categoria inválido.",
      })
      .optional(),
  })
  .strict();

export const createDefaultCategorySchema = z
  .object({
    name: defaultCategoryNameSchema,
    color: defaultCategoryColorSchema,
    icon: defaultCategoryIconSchema,
  })
  .strict();

export const updateDefaultCategorySchema = z
  .object({
    name: defaultCategoryNameSchema.optional(),
    color: defaultCategoryColorSchema,
    icon: defaultCategoryIconSchema,
  })
  .strict()
  .refine(
    (data) => data.name !== undefined || data.color !== undefined || data.icon !== undefined,
    { message: "Informe ao menos um campo para atualizar a categoria padrão." },
  );

export const updateDefaultCategoryStatusSchema = z
  .object({
    status: z.enum([CategoryStatus.ACTIVE, CategoryStatus.INACTIVE] as const, {
      error: "Status de categoria inválido.",
    }),
  })
  .strict();

export const listAdminAuditLogsQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    action: z
      .enum(
        [
          AdminAuditAction.USER_DEACTIVATED,
          AdminAuditAction.USER_REACTIVATED,
          AdminAuditAction.USER_SESSIONS_REVOKED,
          AdminAuditAction.USER_CAPABILITIES_UPDATED,
          AdminAuditAction.SYSTEM_SETTING_UPDATED,
          AdminAuditAction.INVITE_CREATED,
          AdminAuditAction.INVITE_RESENT,
          AdminAuditAction.INVITE_REVOKED,
          AdminAuditAction.FAILURE_RESOLVED,
          AdminAuditAction.FAILURE_REOPENED,
          AdminAuditAction.JOB_RECURRING_TRIGGERED,
          AdminAuditAction.JOB_PURGE_TRIGGERED,
          AdminAuditAction.DEFAULT_CATEGORY_CREATED,
          AdminAuditAction.DEFAULT_CATEGORY_UPDATED,
          AdminAuditAction.DEFAULT_CATEGORY_STATUS_CHANGED,
        ] as const,
        { error: "Ação de auditoria inválida." },
      )
      .optional(),
    targetType: z
      .string({ error: "O tipo de alvo deve ser um texto." })
      .trim()
      .min(1)
      .max(50, "O tipo de alvo deve possuir no máximo 50 caracteres.")
      .optional(),
    actorUserId: z.string().trim().uuid("ID do administrador inválido.").optional(),
    dateFrom: dateBoundarySchema.optional(),
    dateTo: dateBoundarySchema.optional(),
  })
  .strict();
