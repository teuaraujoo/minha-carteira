"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import {
  AUTH_FIELD_CLASS,
  AUTH_PRIMARY_BUTTON_CLASS,
  AuthLabel,
  AuthSmokeShell,
  createRiseMotion,
  type AuthTheme,
} from "@/components/ui/auth-smoke-shell";
import { ApiClientError } from "@/services/api-client";
import { authService } from "@/services/auth.service";
import { cn } from "@/lib/utils";

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "A nova senha deve ter pelo menos 8 caracteres."),
    passwordConfirmation: z
      .string()
      .min(1, "Confirme sua nova senha."),
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: "A senha e a confirmação devem corresponder.",
    path: ["passwordConfirmation"],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

function isPlausibleResetToken(token: string | undefined): token is string {
  if (!token) return false;
  const trimmed = token.trim();
  const parts = trimmed.split(".");
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
}

export type SmokeResetPasswordProps = {
  token?: string;
  defaultTheme?: AuthTheme;
  className?: string;
};

export function SmokeResetPassword({
  token,
  defaultTheme = "light",
  className,
}: SmokeResetPasswordProps) {
  const validToken = isPlausibleResetToken(token) ? token.trim() : null;
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const reduce = useReducedMotion();

  const passwordId = useId();
  const passwordErrorId = useId();
  const confirmId = useId();
  const confirmErrorId = useId();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: "",
      passwordConfirmation: "",
    },
  });

  const watchedPassword = useWatch({ control, name: "password" }) ?? "";
  const watchedConfirmation =
    useWatch({ control, name: "passwordConfirmation" }) ?? "";
  const hasMinLength = watchedPassword.length >= 8;
  const passwordsMatch =
    watchedConfirmation.length > 0 && watchedPassword === watchedConfirmation;

  const submitForm = handleSubmit(async (values) => {
    if (!validToken || submitting) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      await authService.confirmPasswordReset({
        token: validToken,
        password: values.password,
        passwordConfirmation: values.passwordConfirmation,
      });
      setCompleted(true);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível redefinir sua senha. Solicite um novo link e tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <AuthSmokeShell
      brand="Minha Carteira"
      headline="Defina sua nova senha."
      headlineSubtext="Escolha uma senha forte para proteger o acesso às suas finanças."
      defaultTheme={defaultTheme}
      className={className}
    >
      <motion.div {...createRiseMotion(reduce, 1)} className="mb-5">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Voltar para o login
        </Link>
      </motion.div>

      <motion.h1
        {...createRiseMotion(reduce, 2)}
        className="text-[28px] font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[34px] sm:leading-none"
      >
        Criar nova senha
      </motion.h1>
      <motion.p
        {...createRiseMotion(reduce, 3)}
        className="mt-3 text-[15px] text-[var(--muted)]"
      >
        Digite e confirme a nova senha da sua conta.
      </motion.p>

      {completed ? (
        <motion.div
          {...createRiseMotion(reduce, 4)}
          className="mt-8 space-y-5"
        >
          <div
            role="status"
            className="rounded-[14px] border border-emerald-500/30 bg-emerald-500/10 p-4 text-[13.5px] leading-relaxed text-[var(--ink)]"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="font-semibold">Senha redefinida com sucesso</p>
                <p className="text-[var(--ink)]/85">
                  Sua nova senha já está ativa. Por segurança, todas as sessões
                  anteriores foram encerradas.
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/login"
            className={cn(AUTH_PRIMARY_BUTTON_CLASS, "no-underline")}
          >
            Ir para o login
          </Link>
        </motion.div>
      ) : !validToken ? (
        <motion.div
          {...createRiseMotion(reduce, 4)}
          className="mt-8 space-y-5"
        >
          <div
            role="alert"
            className="rounded-[14px] border border-[var(--error)]/35 bg-[var(--error)]/10 p-4 text-[13.5px] leading-relaxed text-[var(--ink)]"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 size-5 shrink-0 text-[var(--error)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold text-[var(--error)]">
                  Link de redefinição inválido
                </p>
                <p className="text-[var(--ink)]/85">
                  O link acessado está incompleto ou expirado. Solicite um novo
                  e-mail de recuperação para continuar.
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/forgot-password"
            className={cn(AUTH_PRIMARY_BUTTON_CLASS, "no-underline")}
          >
            Solicitar novo link
          </Link>
        </motion.div>
      ) : (
        <form onSubmit={submitForm} noValidate className="mt-8 space-y-4">
          <motion.div {...createRiseMotion(reduce, 4)}>
            <AuthLabel htmlFor={passwordId}>Nova senha</AuthLabel>
            <div className="relative">
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                autoFocus
                placeholder="Mínimo de 8 caracteres"
                aria-invalid={errors.password ? "true" : "false"}
                aria-describedby={errors.password ? passwordErrorId : undefined}
                className={cn(
                  AUTH_FIELD_CLASS,
                  "pr-12",
                  errors.password &&
                    "border-[var(--error)] focus:border-[var(--error)]",
                )}
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Exibir senha"}
                className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)] sm:right-2 sm:size-9"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {errors.password && (
              <p
                id={passwordErrorId}
                role="alert"
                className="mt-1.5 text-[12px] font-medium text-[var(--error)]"
              >
                {errors.password.message}
              </p>
            )}
          </motion.div>

          <motion.div {...createRiseMotion(reduce, 5)}>
            <AuthLabel htmlFor={confirmId}>Confirmar nova senha</AuthLabel>
            <div className="relative">
              <input
                id={confirmId}
                type={showConfirmation ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Repita a nova senha"
                aria-invalid={errors.passwordConfirmation ? "true" : "false"}
                aria-describedby={
                  errors.passwordConfirmation ? confirmErrorId : undefined
                }
                className={cn(
                  AUTH_FIELD_CLASS,
                  "pr-12",
                  errors.passwordConfirmation &&
                    "border-[var(--error)] focus:border-[var(--error)]",
                )}
                {...register("passwordConfirmation")}
              />
              <button
                type="button"
                onClick={() => setShowConfirmation((prev) => !prev)}
                aria-label={
                  showConfirmation
                    ? "Ocultar confirmação de senha"
                    : "Exibir confirmação de senha"
                }
                className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)] sm:right-2 sm:size-9"
              >
                {showConfirmation ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {errors.passwordConfirmation && (
              <p
                id={confirmErrorId}
                role="alert"
                className="mt-1.5 text-[12px] font-medium text-[var(--error)]"
              >
                {errors.passwordConfirmation.message}
              </p>
            )}
          </motion.div>

          <motion.ul
            {...createRiseMotion(reduce, 6)}
            className="space-y-1 rounded-[12px] border border-[var(--line)] bg-[var(--field)] px-3.5 py-2.5 text-[12px]"
          >
            <li
              className={cn(
                "flex items-center gap-2 transition-colors",
                hasMinLength
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-[var(--muted)]",
              )}
            >
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              Pelo menos 8 caracteres
            </li>
            <li
              className={cn(
                "flex items-center gap-2 transition-colors",
                passwordsMatch
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-[var(--muted)]",
              )}
            >
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              As duas senhas coincidem
            </li>
          </motion.ul>

          {errorMessage && (
            <div
              role="alert"
              className="space-y-2 rounded-[12px] border border-[var(--error)]/35 bg-[var(--error)]/10 px-3.5 py-3 text-[12.5px] text-[var(--error)]"
            >
              <p className="font-medium">{errorMessage}</p>
              <Link
                href="/forgot-password"
                className="inline-block font-semibold underline underline-offset-2"
              >
                Solicitar um novo link de redefinição
              </Link>
            </div>
          )}

          <motion.div {...createRiseMotion(reduce, 7)} className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className={AUTH_PRIMARY_BUTTON_CLASS}
            >
              {submitting ? (
                <LoaderCircle className="size-[18px] animate-spin" />
              ) : (
                "Salvar nova senha"
              )}
            </button>
          </motion.div>
        </form>
      )}
    </AuthSmokeShell>
  );
}
