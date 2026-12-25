"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  LoaderCircle,
  Mail,
  ShieldAlert,
} from "lucide-react";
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

const requestReactivationSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Informe o e-mail da sua conta.")
    .email("Informe um e-mail válido."),
});

type RequestReactivationValues = z.infer<typeof requestReactivationSchema>;

function isPlausibleReactivationToken(token: string | undefined): token is string {
  if (!token) return false;
  const trimmed = token.trim();
  const parts = trimmed.split(".");
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
}

function formatDeactivatedAtLabel(deactivatedAt: string | undefined): string | null {
  if (!deactivatedAt) return null;
  const timestamp = Date.parse(deactivatedAt);
  if (!Number.isFinite(timestamp)) return null;
  const formattedDate = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(timestamp));
  const formattedTime = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
  return `Desativada em ${formattedDate} às ${formattedTime}`;
}

export type SmokeReactivateAccountProps = {
  token?: string;
  initialEmail?: string;
  deactivatedAt?: string;
  defaultTheme?: AuthTheme;
  className?: string;
};

export function SmokeReactivateAccount({
  token,
  initialEmail = "",
  deactivatedAt,
  defaultTheme = "light",
  className,
}: SmokeReactivateAccountProps) {
  const hasTokenParam = token !== undefined && token.trim().length > 0;
  const validToken = isPlausibleReactivationToken(token) ? token.trim() : null;
  const deactivatedLabel = formatDeactivatedAtLabel(deactivatedAt);
  const reduce = useReducedMotion();

  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSentMessage, setRequestSentMessage] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState("");

  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmCompleted, setConfirmCompleted] = useState(false);

  const emailId = useId();
  const emailErrorId = useId();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RequestReactivationValues>({
    resolver: zodResolver(requestReactivationSchema),
    defaultValues: {
      email: initialEmail,
    },
  });

  const handleRequestLink = handleSubmit(async (values) => {
    if (requestSubmitting) return;
    setRequestError(null);
    setRequestSubmitting(true);

    try {
      const normalizedEmail = values.email.trim().toLowerCase();
      const response = await authService.requestAccountReactivation({
        email: normalizedEmail,
      });
      setSentEmail(normalizedEmail);
      setRequestSentMessage(
        response?.message ||
          "Se houver uma conta inativa associada a este e-mail, enviaremos um link para reativação.",
      );
    } catch (error) {
      setRequestError(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível enviar o link de reativação. Tente novamente.",
      );
    } finally {
      setRequestSubmitting(false);
    }
  });

  async function handleConfirmReactivation() {
    if (!validToken || confirmSubmitting) return;
    setConfirmError(null);
    setConfirmSubmitting(true);

    try {
      await authService.confirmAccountReactivation({ token: validToken });
      setConfirmCompleted(true);
    } catch (error) {
      setConfirmError(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível reativar sua conta. Solicite um novo link.",
      );
    } finally {
      setConfirmSubmitting(false);
    }
  }

  return (
    <AuthSmokeShell
      brand="Minha Carteira"
      headline="Retome sua conta com segurança."
      headlineSubtext="Seus dados financeiros continuam preservados e prontos para você continuar."
      defaultTheme={defaultTheme}
      className={className}
    >
      <motion.div {...createRiseMotion(reduce, 1)} className="mb-5">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] sm:min-h-0"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Voltar para o login
        </Link>
      </motion.div>

      <motion.h1
        {...createRiseMotion(reduce, 2)}
        className="text-[28px] font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[34px] sm:leading-none"
      >
        {hasTokenParam
          ? confirmCompleted
            ? "Conta reativada"
            : "Confirmar reativação"
          : "Conta desativada"}
      </motion.h1>

      <motion.p
        {...createRiseMotion(reduce, 3)}
        className="mt-3 text-[15px] leading-relaxed text-[var(--muted)]"
      >
        {hasTokenParam
          ? confirmCompleted
            ? "Sua conta está ativa novamente. Entre normalmente para acessar suas finanças."
            : "Confirme abaixo para reativar seu acesso ao Minha Carteira."
          : "Esta conta foi desativada, mas seus lançamentos, metas e contas permanecem preservados."}
      </motion.p>

      {hasTokenParam ? (
        confirmCompleted ? (
          <motion.div
            {...createRiseMotion(reduce, 4)}
            className="mt-8 space-y-5"
          >
            <div
              role="status"
              className="rounded-[14px] border border-[var(--success)]/35 bg-[var(--success)]/10 p-4 text-[13.5px] leading-relaxed text-[var(--ink)]"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-[var(--success)]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--ink)]">
                    Conta reativada com sucesso
                  </p>
                  <p className="text-[var(--muted)]">
                    Você já pode acessar normalmente com seu e-mail e senha.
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
                    Link de reativação inválido
                  </p>
                  <p className="text-[var(--ink)]/85">
                    O link acessado está incompleto ou malformado. Solicite um
                    novo e-mail de reativação para continuar.
                  </p>
                </div>
              </div>
            </div>

            <Link
              href="/reactivate-account"
              className={cn(AUTH_PRIMARY_BUTTON_CLASS, "no-underline")}
            >
              Solicitar novo link de reativação
            </Link>
          </motion.div>
        ) : (
          <motion.div
            {...createRiseMotion(reduce, 4)}
            className="mt-8 space-y-5"
          >
            <div className="rounded-[14px] border border-[var(--line)] bg-[var(--field)] p-4 text-[13.5px] leading-relaxed text-[var(--ink)]">
              <p>
                Clique no botão abaixo para ativar sua conta novamente. Por
                segurança, sessões anteriores permanecem encerradas.
              </p>
            </div>

            {confirmError && (
              <div
                role="alert"
                className="rounded-[14px] border border-[var(--error)]/35 bg-[var(--error)]/10 p-4 text-[13px] font-medium text-[var(--error)]"
              >
                {confirmError}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmReactivation}
              disabled={confirmSubmitting}
              className={AUTH_PRIMARY_BUTTON_CLASS}
            >
              {confirmSubmitting ? (
                <LoaderCircle className="size-[18px] animate-spin" />
              ) : (
                "Confirmar reativação da conta"
              )}
            </button>

            {confirmError && (
              <Link
                href="/reactivate-account"
                className="flex h-11 w-full items-center justify-center rounded-[14px] border border-[var(--line)] bg-[var(--field)] text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--muted)]/60"
              >
                Solicitar novo link de reativação
              </Link>
            )}
          </motion.div>
        )
      ) : requestSentMessage ? (
        <motion.div
          {...createRiseMotion(reduce, 4)}
          className="mt-8 space-y-5"
        >
          <div
            role="status"
            className="rounded-[14px] border border-[var(--success)]/35 bg-[var(--success)]/10 p-4 text-[13.5px] leading-relaxed text-[var(--ink)]"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 size-5 shrink-0 text-[var(--success)]"
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="font-semibold text-[var(--ink)]">
                  Solicitação enviada
                </p>
                <p className="text-[var(--ink)]/90">{requestSentMessage}</p>
                <p className="text-[12.5px] text-[var(--muted)]">
                  Confira a caixa de entrada e a pasta de spam de{" "}
                  <span className="font-medium text-[var(--ink)]">
                    {sentEmail}
                  </span>
                  . O link expira em 15 minutos.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setRequestSentMessage(null);
              setRequestError(null);
            }}
            className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--field)] text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--muted)]/60"
          >
            <Mail className="size-4" aria-hidden="true" />
            Reenviar link
          </button>

          <Link
            href="/login"
            className={cn(AUTH_PRIMARY_BUTTON_CLASS, "no-underline")}
          >
            Voltar para o login
          </Link>
        </motion.div>
      ) : (
        <div className="mt-7 space-y-5">
          <motion.div
            {...createRiseMotion(reduce, 4)}
            className="rounded-[14px] border border-amber-500/35 bg-amber-500/10 p-4 text-[13.5px] leading-relaxed text-[var(--ink)]"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">Acesso temporariamente bloqueado</p>
                {deactivatedLabel && (
                  <p className="text-[12.5px] font-medium text-amber-700 dark:text-amber-300">
                    {deactivatedLabel}
                  </p>
                )}
                <p className="text-[12.5px] text-[var(--muted)]">
                  Informe seu e-mail para receber um link de confirmação válido
                  por 15 minutos e restaurar seu acesso.
                </p>
              </div>
            </div>
          </motion.div>

          <form onSubmit={handleRequestLink} noValidate className="space-y-4">
            <motion.div {...createRiseMotion(reduce, 5)}>
              <AuthLabel htmlFor={emailId}>E-mail da conta</AuthLabel>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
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

            {requestError && (
              <p
                role="alert"
                className="text-[12px] font-medium text-[var(--error)]"
              >
                {requestError}
              </p>
            )}

            <motion.div {...createRiseMotion(reduce, 6)} className="pt-1">
              <button
                type="submit"
                disabled={requestSubmitting}
                className={AUTH_PRIMARY_BUTTON_CLASS}
              >
                {requestSubmitting ? (
                  <LoaderCircle className="size-[18px] animate-spin" />
                ) : (
                  "Enviar link de reativação"
                )}
              </button>
            </motion.div>
          </form>
        </div>
      )}
    </AuthSmokeShell>
  );
}
