"use client";

import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, Clock, Eye, EyeOff, LoaderCircle, Lock, ShieldAlert } from "lucide-react";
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
import {
  savePendingAuthEmail,
  savePendingMfaChallenge,
} from "@/lib/auth-onboarding-storage";
import { ApiClientError } from "@/services/api-client";
import { authService } from "@/services/auth.service";
import { cn } from "@/lib/utils";

const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Informe seu e-mail de acesso.")
    .email("Informe um e-mail válido."),
  password: z.string().optional(),
});

export type SmokeLoginFormValues = z.infer<typeof loginFormSchema>;

export type SmokeLoginProps = {
  brand?: string;
  headline?: string;
  headlineSubtext?: string;
  title?: string;
  subtitle?: string;
  initialEmail?: string;
  initialOAuthError?: string;
  initialRestrictionReason?: string;
  /** Estado inicial do modo somente convidados resolvido no servidor (`null` dispara fallback no cliente). */
  initialInviteOnlyEnabled?: boolean | null;
  /** Permite forçar explicitamente a exibição ou ocultação do bloco de login com Google. */
  showGoogleSignIn?: boolean;
  /** Chamado com o e-mail validado do formulário. */
  onSubmit?: (values: SmokeLoginFormValues) => void | Promise<void>;
  onGoogleSignIn?: () => void | Promise<void>;
  mfaHref?: string;
  termsHref?: string;
  privacyHref?: string;
  defaultTheme?: AuthTheme;
  className?: string;
};

type AccessRestrictionState = {
  reason: "INVITE_ONLY" | "INVITE_EXPIRED" | "ACCOUNT_SUSPENDED_BY_ADMIN";
  title: string;
  message: string;
};

function resolveInitialOAuthError(code?: string): string | null {
  const normalized = code?.trim().toLowerCase();
  if (!normalized) return null;

  switch (normalized) {
    case "cancelled":
      return "Login com Google cancelado. Tente novamente ou entre com seu e-mail.";
    case "invalid_state":
      return "Não foi possível validar a solicitação de login com Google. Tente novamente.";
    case "oauth_unavailable":
      return "O login com Google não está disponível no momento.";
    case "email_not_verified":
      return "Seu e-mail do Google ainda não foi verificado.";
    case "oauth_failed":
    case "callback_failed":
      return "Não foi possível concluir o login com Google. Tente novamente.";
    default:
      return "Não foi possível concluir o login com Google. Tente novamente.";
  }
}

function resolveInitialRestriction(reason?: string): AccessRestrictionState | null {
  const normalized = reason?.trim().toUpperCase();
  if (normalized === "INVITE_ONLY") {
    return {
      reason: "INVITE_ONLY",
      title: "Apenas convidados",
      message:
        "No momento, o acesso à plataforma é exclusivo para usuários convidados.",
    };
  }
  if (normalized === "INVITE_EXPIRED") {
    return {
      reason: "INVITE_EXPIRED",
      title: "Convite expirado",
      message:
        "Seu convite de acesso expirou. Solicite um novo convite para continuar.",
    };
  }
  if (normalized === "ACCOUNT_SUSPENDED_BY_ADMIN") {
    return {
      reason: "ACCOUNT_SUSPENDED_BY_ADMIN",
      title: "Conta suspensa pela administração",
      message:
        "Sua conta foi suspensa pela administração. Entre em contato com o suporte.",
    };
  }
  return null;
}

function formatRateLimitErrorMessage(error: ApiClientError): string {
  const nextAttemptAt =
    error.details &&
    typeof error.details === "object" &&
    "nextAttemptAt" in error.details &&
    typeof (error.details as { nextAttemptAt?: unknown }).nextAttemptAt === "string"
      ? (error.details as { nextAttemptAt: string }).nextAttemptAt
      : undefined;
  const remainingSeconds = nextAttemptAt
    ? Math.max(1, Math.ceil((Date.parse(nextAttemptAt) - Date.now()) / 1000))
    : null;
  return remainingSeconds
    ? `${error.message} Tente novamente em ${remainingSeconds}s.`
    : error.message;
}

export function SmokeLogin({
  brand = "Minha Carteira",
  headline = "Clareza para cada decisão financeira.",
  headlineSubtext = "Organize contas, categorias e metas em um só lugar.",
  title = "Bem-vindo de volta",
  subtitle = "Acesse sua conta para acompanhar suas finanças.",
  initialEmail = "",
  initialOAuthError = "",
  initialRestrictionReason = "",
  initialInviteOnlyEnabled,
  showGoogleSignIn,
  onSubmit,
  onGoogleSignIn,
  mfaHref = "/login/mfa",
  termsHref = "/terms",
  privacyHref = "/privacy",
  defaultTheme = "light",
  className,
}: SmokeLoginProps) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "password">("email");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<null | "form" | "google">(null);
  const [inviteOnlyEnabled, setInviteOnlyEnabled] = useState<boolean | null>(
    () => (initialInviteOnlyEnabled === undefined ? false : initialInviteOnlyEnabled),
  );
  const [accessRestriction, setAccessRestriction] =
    useState<AccessRestrictionState | null>(() =>
      resolveInitialRestriction(initialRestrictionReason),
    );
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    resolveInitialRestriction(initialRestrictionReason)
      ? null
      : resolveInitialOAuthError(initialOAuthError),
  );
  const reduce = useReducedMotion();

  useEffect(() => {
    if (showGoogleSignIn !== undefined || inviteOnlyEnabled !== null) {
      return;
    }

    let active = true;
    authService
      .getAccessPolicy()
      .then((policy) => {
        if (active) {
          setInviteOnlyEnabled(policy.inviteOnlyEnabled);
        }
      })
      .catch(() => {
        // Mantém oculto em caso de indisponibilidade para não exibir login Google indevidamente no modo invite-only.
      });

    return () => {
      active = false;
    };
  }, [showGoogleSignIn, inviteOnlyEnabled]);

  const shouldShowGoogleSignIn =
    showGoogleSignIn !== undefined
      ? showGoogleSignIn
      : inviteOnlyEnabled === false;

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setBusy(null);
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  const emailId = useId();
  const emailErrorId = useId();
  const passwordId = useId();
  const passwordErrorId = useId();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors },
  } = useForm<SmokeLoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: initialEmail.trim().slice(0, 255),
      password: "",
    },
  });

  const currentEmail = useWatch({ control, name: "email" }) ?? "";

  const handleBackToEmail = () => {
    setStep("email");
    setValue("password", "");
    setShowPassword(false);
    setErrorMessage(null);
    setAccessRestriction(null);
  };

  const submitForm = handleSubmit(async (values) => {
    if (busy) return;
    setErrorMessage(null);
    setAccessRestriction(null);

    if (step === "password" && (!values.password || values.password.length === 0)) {
      setError("password", {
        type: "manual",
        message: "Informe sua senha de acesso.",
      });
      return;
    }

    setBusy("form");
    try {
      savePendingAuthEmail(values.email);

      if (onSubmit) {
        await onSubmit(values);
        return;
      }

      if (step === "email") {
        const result = await authService.identifyEmail({ email: values.email });
        if (!result.isRegistered) {
          savePendingMfaChallenge({
            challengeId: result.challengeId,
            nextAttemptAt: result.nextAttemptAt,
          });
          router.push(`${mfaHref}?email=${encodeURIComponent(values.email)}`);
          return;
        }

        if (result.hasPassword === false) {
          setErrorMessage(
            shouldShowGoogleSignIn
              ? 'Esta conta utiliza login com Google. Clique em "Entrar com Google" acima ou defina uma senha em "Esqueceu sua senha?".'
              : 'Esta conta utiliza login com Google, indisponível no modo somente convidados. Defina uma senha em "Esqueceu sua senha?".',
          );
          return;
        }

        setStep("password");
        return;
      }

      const mfaResult = await authService.login({
        identifier: values.email,
        password: values.password ?? "",
      });
      savePendingMfaChallenge({
        challengeId: mfaResult.challengeId,
        nextAttemptAt: mfaResult.nextAttemptAt,
      });
      router.push(`${mfaHref}?email=${encodeURIComponent(values.email)}`);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 403 && step === "email") {
        const details =
          error.details && typeof error.details === "object"
            ? (error.details as { reason?: unknown; inactivatedAt?: unknown })
            : null;
        const reason = details?.reason;
        if (reason === "ACCOUNT_SUSPENDED_BY_ADMIN") {
          setAccessRestriction({
            reason: "ACCOUNT_SUSPENDED_BY_ADMIN",
            title: "Conta suspensa pela administração",
            message:
              error.message ||
              "Sua conta foi suspensa pela administração. Entre em contato com o suporte.",
          });
          return;
        }

        const isInactiveAccount =
          reason === "ACCOUNT_INACTIVE" ||
          (!reason && error.message.toLowerCase().includes("inativa"));

        if (isInactiveAccount) {
          const query = new URLSearchParams();
          query.set("email", values.email.trim().toLowerCase());
          if (
            typeof details?.inactivatedAt === "string" &&
            details.inactivatedAt.trim().length > 0
          ) {
            query.set("deactivatedAt", details.inactivatedAt);
          }
          router.push(`/reactivate-account?${query.toString()}`);
          return;
        }

        if (reason === "INVITE_ONLY") {
          setAccessRestriction({
            reason: "INVITE_ONLY",
            title: "Apenas convidados",
            message: error.message,
          });
          return;
        }

        if (reason === "INVITE_EXPIRED") {
          setAccessRestriction({
            reason: "INVITE_EXPIRED",
            title: "Convite expirado",
            message: error.message,
          });
          return;
        }
      }

      if (error instanceof ApiClientError && error.status === 429) {
        setErrorMessage(formatRateLimitErrorMessage(error));
      } else {
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : "Não foi possível continuar com o acesso.",
        );
      }
    } finally {
      setBusy(null);
    }
  });

  const handleGoogle = async () => {
    if (busy) return;
    setErrorMessage(null);
    setAccessRestriction(null);
    setBusy("google");

    if (onGoogleSignIn) {
      try {
        await onGoogleSignIn();
      } finally {
        setBusy(null);
      }
      return;
    }

    // Mantém busy="google" enquanto o navegador redireciona para o endpoint OAuth.
    window.location.assign(authService.getGoogleOAuthStartUrl());
  };

  return (
    <AuthSmokeShell
      brand={brand}
      headline={headline}
      headlineSubtext={headlineSubtext}
      defaultTheme={defaultTheme}
      className={className}
    >
      <motion.h1
        {...createRiseMotion(reduce, 2)}
        className="text-[28px] font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[34px] sm:leading-none"
      >
        {title}
      </motion.h1>
      <motion.p
        {...createRiseMotion(reduce, 3)}
        className="mt-3 text-[15px] text-[var(--muted)]"
      >
        {subtitle}
      </motion.p>

      {shouldShowGoogleSignIn ? (
        <>
          <motion.div {...createRiseMotion(reduce, 4)} className="mt-9">
            <ProviderButton
              onClick={handleGoogle}
              busy={busy === "google"}
              disabled={!!busy}
            >
              <GoogleIcon className="size-[18px]" />
              Entrar com Google
            </ProviderButton>
          </motion.div>

          <motion.div
            {...createRiseMotion(reduce, 5)}
            className="my-7 flex items-center gap-3 text-[12px] text-[var(--muted)]"
          >
            <span className="h-px flex-1 bg-[var(--line)]" />
            <span>Ou entre com e-mail</span>
            <span className="h-px flex-1 bg-[var(--line)]" />
          </motion.div>
        </>
      ) : null}

      <form
        onSubmit={submitForm}
        noValidate
        className={cn("space-y-4", !shouldShowGoogleSignIn && "mt-9")}
      >
        {step === "email" ? (
          <motion.div {...createRiseMotion(reduce, 6)}>
            <AuthLabel htmlFor={emailId}>E-mail de acesso</AuthLabel>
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
        ) : (
          <motion.div {...createRiseMotion(reduce, 6)} className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--line)] bg-[var(--field)] px-3.5 py-2.5 text-[13px]">
              <span className="truncate font-medium text-[var(--ink)]">
                {currentEmail}
              </span>
              <button
                type="button"
                onClick={handleBackToEmail}
                className="-my-2 inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 px-2 text-[12px] font-medium text-[var(--accent)] hover:underline sm:min-h-0 sm:py-1"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Alterar
              </button>
            </div>

            <div>
              <AuthLabel htmlFor={passwordId}>Senha de acesso</AuthLabel>
              <div className="relative">
                <input
                  id={passwordId}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  autoFocus
                  placeholder="Digite sua senha"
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
            </div>
          </motion.div>
        )}

        {accessRestriction && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[14px] border border-[var(--error)]/40 bg-[color-mix(in_oklab,var(--error)_10%,transparent)] px-3.5 py-3 text-left text-[13px] leading-snug text-[var(--ink)]"
          >
            {accessRestriction.reason === "ACCOUNT_SUSPENDED_BY_ADMIN" ? (
              <ShieldAlert
                className="mt-0.5 size-4 shrink-0 text-[var(--error)]"
                aria-hidden="true"
              />
            ) : accessRestriction.reason === "INVITE_ONLY" ? (
              <Lock
                className="mt-0.5 size-4 shrink-0 text-[var(--error)]"
                aria-hidden="true"
              />
            ) : (
              <Clock
                className="mt-0.5 size-4 shrink-0 text-[var(--error)]"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-[var(--error)]">
                {accessRestriction.title}
              </p>
              <p className="break-words text-[var(--ink)]/90">
                {accessRestriction.message}
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="text-[12px] font-medium text-[var(--error)]"
          >
            {errorMessage}
          </p>
        )}

        <motion.div {...createRiseMotion(reduce, 7)} className="pt-2">
          <button
            type="submit"
            disabled={!!busy}
            className={AUTH_PRIMARY_BUTTON_CLASS}
          >
            {busy === "form" ? (
              <LoaderCircle className="size-[18px] animate-spin" />
            ) : step === "email" ? (
              "Continuar"
            ) : (
              "Entrar"
            )}
          </button>
        </motion.div>
      </form>

      <motion.div
        {...createRiseMotion(reduce, 8)}
        className="mt-3 flex justify-center"
      >
        <Link
          href={
            currentEmail.trim()
              ? `/forgot-password?email=${encodeURIComponent(currentEmail.trim())}`
              : "/forgot-password"
          }
          className="text-[12.5px] font-medium text-[var(--ink)] underline underline-offset-2 transition-opacity hover:opacity-75"
        >
          Esqueceu sua senha?
        </Link>
      </motion.div>

      <motion.p
        {...createRiseMotion(reduce, 9)}
        className="mt-4 text-center text-[12px] text-[var(--muted)]"
      >
        Ao continuar, você concorda com nossos{" "}
        <Link
          href={termsHref}
          className="text-[var(--ink)] underline underline-offset-2 transition-colors hover:text-[var(--accent)]"
        >
          Termos de Uso
        </Link>{" "}
        e{" "}
        <Link
          href={privacyHref}
          className="text-[var(--ink)] underline underline-offset-2 transition-colors hover:text-[var(--accent)]"
        >
          Política de Privacidade
        </Link>
        .
      </motion.p>
    </AuthSmokeShell>
  );
}

function ProviderButton({
  children,
  busy,
  ...props
}: {
  children: ReactNode;
  busy: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--field)] text-[14px] font-medium text-[var(--ink)] shadow-[0_1px_2px_rgb(1_32_72/0.05)] transition-[transform,border-color,background-color] duration-300 hover:border-[var(--muted)]/50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
    >
      {busy ? <LoaderCircle className="size-[17px] animate-spin" /> : children}
    </button>
  );
}

/* ---------------------------------------------------------------------------
 * Ícone do Google
 * ------------------------------------------------------------------------- */

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
