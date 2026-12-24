import { z } from "zod";
import { createStrictCivilOrIsoDateSchema } from "../../../../shared/presentation/http/strict-date-schema.js";
import { GroupStatus } from "../../domain/enums/group.enums.js";

const MAX_DECIMAL_14_2 = 999_999_999_999.99;

const moneyAmountSchema = z
  .number({ message: "Informe um valor numérico válido." })
  .finite("Informe um valor numérico finito.")
  .positive("O valor deve ser maior que zero.")
  .max(MAX_DECIMAL_14_2, "O valor excede o limite máximo permitido.")
  .refine(
    (val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-6,
    "O valor pode ter no máximo 2 casas decimais.",
  );

const strictDateSchema = createStrictCivilOrIsoDateSchema();

export const groupIdParamSchema = z.object({
  groupId: z.string().uuid("O identificador do grupo deve ser um UUID válido."),
});

export const groupMemberParamSchema = z.object({
  groupId: z.string().uuid("O identificador do grupo deve ser um UUID válido."),
  memberId: z.string().uuid("O identificador do integrante deve ser um UUID válido."),
});

export const listGroupsQuerySchema = z.object({
  status: z.nativeEnum(GroupStatus).optional(),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, "O nome do grupo deve ter pelo menos 2 caracteres.").max(80),
  description: z.string().trim().max(255).nullable().optional(),
  icon: z.string().trim().min(1).max(40).nullable().optional(),
  goal: moneyAmountSchema.nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
  inviteeIds: z.array(z.string().uuid("Identificador de amigo inválido.")).max(50).optional(),
});

export const createGroupFromGoalSchema = z
  .object({
    goalId: z.string().uuid("O identificador da meta deve ser um UUID válido."),
    name: z.string().trim().min(2, "O nome do grupo deve ter pelo menos 2 caracteres.").max(80).optional(),
    description: z.string().trim().max(255).nullable().optional(),
    icon: z.string().trim().min(1).max(40).nullable().optional(),
    goal: moneyAmountSchema.nullable().optional(),
    targetDate: strictDateSchema.nullable().optional(),
    inviteeIds: z.array(z.string().uuid("Identificador de amigo inválido.")).max(50).optional(),
  })
  .strict();

export const updateGroupSchema = z.object({
  name: z.string().trim().min(2, "O nome do grupo deve ter pelo menos 2 caracteres.").max(80).optional(),
  description: z.string().trim().max(255).nullable().optional(),
  icon: z.string().trim().min(1).max(40).nullable().optional(),
  goal: moneyAmountSchema.nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
  status: z.nativeEnum(GroupStatus).optional(),
});

export const inviteFriendSchema = z.object({
  userId: z.string().uuid("O identificador do usuário convidado deve ser um UUID válido."),
});

export const createGroupContributionSchema = z.object({
  accountId: z.string().uuid("Selecione uma conta financeira válida."),
  amount: moneyAmountSchema,
  description: z.string().trim().max(160).nullable().optional(),
  contributedAt: z.coerce.date().optional(),
});
