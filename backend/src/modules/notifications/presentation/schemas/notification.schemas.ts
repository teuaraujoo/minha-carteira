import { z } from "zod";

export const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid("O identificador da notificação deve ser um UUID válido."),
});

export const listNotificationsQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    unreadOnly: z
      .enum(["true", "false"], { error: "O parâmetro unreadOnly deve ser 'true' ou 'false'." })
      .optional(),
  })
  .strict();

export const updateNotificationPreferencesSchema = z
  .object({
    socialEnabled: z.boolean().optional(),
    goalsGroupsEnabled: z.boolean().optional(),
    financeEnabled: z.boolean().optional(),
    securityEnabled: z.boolean().optional(),
    soundEnabled: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Informe ao menos uma preferência de notificação para atualização.",
  );
