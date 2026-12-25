import z from "zod";
import { ALLOWED_IMAGE_TYPES, MAX_PROFILE_IMAGE_SIZE } from "../../../storage/application/constants/image.constants.js";

export const createUserSchema = z
  .object({
    username: z
      .string({ error: "Nome de usuário deve ser uma string." })
      .trim()
      .toLowerCase()
      .min(5, "Nome de usuário é obrigatório.")
      .refine((username) => !username.includes("@"), "Nome de usuário não pode conter @."),
    name: z
      .string({ error: "Nome deve ser uma string." })
      .trim()
      .min(5, "Nome é obrigatório."),
    email: z
      .string({ error: "E-mail deve ser uma string." })
      .trim()
      .min(5, "E-mail é obrigatório.")
      .email("E-mail inválido.")
      .toLowerCase(),
    phone: z
      .string({ error: "Telefone deve ser uma string." })
      .trim()
      .regex(/^\+55\d{2}9\d{8}$/, "Telefone deve seguir o formato de celular brasileiro +55, DDD e número com 9 dígitos."),
    password: z
      .string({ error: "Senha deve ser uma string." })
      .min(8, "Senha é obrigatória.")
  })
  .strict();


export const uploadProfileImageSchema = z.object({
  image: z.object({
    content: z.instanceof(Buffer),
    contentType: z.string().refine((value) => ALLOWED_IMAGE_TYPES.has(value), "Tipo de imagem não permitido."),
    size: z.number().int().positive().max(MAX_PROFILE_IMAGE_SIZE, "Imagem excede o limite de 10 MiB."),
  }).strict().refine((image) => image.content.length === image.size, "Tamanho da imagem inválido."),
}).strict();

export const updateUserProfileSchema = z.object({
  name: z.string({ error: "Nome deve ser uma string." }).trim().min(5, "Nome deve possuir pelo menos 5 caracteres.").optional(),
  phone: z.string({ error: "Telefone deve ser uma string." }).trim().regex(/^\+55\d{2}9\d{8}$/, "Telefone deve seguir o formato de celular brasileiro +55, DDD e número com 9 dígitos.").optional(),
  allowFriendRequests: z.boolean({ error: "A preferência de convites de amizade deve ser um booleano." }).optional(),
  allowGroupInvites: z.boolean({ error: "A preferência de convites para grupos deve ser um booleano." }).optional(),
}).strict().refine(
  (input) =>
    input.name !== undefined ||
    input.phone !== undefined ||
    input.allowFriendRequests !== undefined ||
    input.allowGroupInvites !== undefined,
  "Informe ao menos um campo para atualizar.",
);

export type CreateUserRequestDto = z.infer<typeof createUserSchema>;
export type UploadProfileImageRequestDto = z.infer<typeof uploadProfileImageSchema>;
export type UpdateUserProfileRequestDto = z.infer<typeof updateUserProfileSchema>;
