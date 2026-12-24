"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, CheckCircle2, LoaderCircle, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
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

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Informe seu e-mail de acesso.")
    .email("Informe um e-mail válido."),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export type SmokeForgotPasswordProps = {
  initialEmail?: string;
  defaultTheme?: AuthTheme;
  className?: string;
};

export function SmokeForgotPassword({
  initialEmail = "",
  defaultTheme = "light",
  className,
}: SmokeForgotPasswordProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string>("");
  const reduce = useReducedMotion();

  const emailId = useId();
  const emailErrorId = useId();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: initialEmail,
    },
  });

  const submitForm = handleSubmit(async (values) => {
    if (submitting) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const normalizedEmail = values.email.trim().toLowerCase();
      const response = await authService.requestPasswordReset({
        email: normalizedEmail,
      });
      setSubmittedEmail(normalizedEmail);
      setSubmittedMessage(
        response?.message ||
          "Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível solicitar a recuperação de senha. Tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <AuthSmokeShell
      brand="Minha Carteira"
      headline="Recupere o acesso com segurança."
      headlineSubtext="Enviaremos um link temporário para você definir uma nova senha."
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
        Redefinir senha
      </motion.h1>
      <motion.p
        {...createRiseMotion(reduce, 3)}
        className="mt-3 text-[15px] text-[var(--muted)]"
      >
        Informe o e-mail da sua conta para receber o link de redefinição.
      </motion.p>

      {submittedMessage ? (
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
                <p className="font-semibold">Solicitação enviada</p>
                <p className="text-[var(--ink)]/85">{submittedMessage}</p>
                <p className="text-[12px] text-[var(--muted)]">
                  Verifique a caixa de entrada e o spam de{" "}
                  <span className="font-medium text-[var(--ink)]">
                    {submittedEmail}
                  </span>
                  . O link tem validade de 15 minutos.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <Link
              href="/login"
              className={cn(AUTH_PRIMARY_BUTTON_CLASS, "no-underline")}
            >
              Voltar para o login
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmittedMessage(null);
                setErrorMessage(null);
              }}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--field)] text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--muted)]/50"
            >
              <Mail className="size-4" aria-hidden="true" />
              Enviar para outro e-mail
            </button>
          </div>
        </motion.div>
      ) : (
        <form onSubmit={submitForm} noValidate className="mt-8 space-y-4">
          <motion.div {...createRiseMotion(reduce, 4)}>
            <AuthLabel htmlFor={emailId}>E-mail cadastrado</AuthLabel>
            <input
              id={emailId}
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="voce@exemplo.com"
              aria-invalid={errors.email ? "true" : "false"}
              aria-describedby={errors.email ? emailErrorId : undefined}
              className={cn(
                AUTH_FIELD_CLASS,
                errors.email &&
                  "border-[var(--error)] focus:border-[var(--error)]",
              )}
              {...register("email")}
            />
            {errors.email && (
              <p
                id={emailErrorId}
                role="alert"
                className="mt-1.5 text-[12px] font-medium text-[var(--error)]"
              >
                {errors.email.message}
              </p>
            )}
          </motion.div>

          {errorMessage && (
            <p
              role="alert"
              className="text-[12px] font-medium text-[var(--error)]"
            >
              {errorMessage}
            </p>
          )}

          <motion.div {...createRiseMotion(reduce, 5)} className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className={AUTH_PRIMARY_BUTTON_CLASS}
            >
              {submitting ? (
                <LoaderCircle className="size-[18px] animate-spin" />
              ) : (
                "Enviar link de redefinição"
              )}
            </button>
          </motion.div>
        </form>
      )}
    </AuthSmokeShell>
  );
}
