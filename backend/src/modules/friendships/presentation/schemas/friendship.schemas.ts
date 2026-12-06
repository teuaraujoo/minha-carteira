import { z } from "zod";

export const friendshipIdParamSchema = z.object({
  friendshipId: z.string().uuid("O identificador da amizade deve ser um UUID válido."),
});

export const sendFriendshipRequestSchema = z.object({
  addresseeId: z.string().uuid("O identificador do usuário destinatário deve ser um UUID válido."),
});

export const searchUsersQuerySchema = z.object({
  q: z.string().trim().min(2, "Informe pelo menos 2 caracteres para buscar usuários.").max(60),
});
