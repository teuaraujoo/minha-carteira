"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Loader2,
  Sparkles,
  Wallet,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  ACCOUNT_TYPE_OPTIONS,
  type AccountType,
} from "@/components/accounts/account-catalog";
import {
  ONBOARDING_GOAL_BY_VALUE,
  ONBOARDING_GOAL_OPTIONS,
  QUICK_ACCOUNT_PRESETS,
  type QuickAccountPreset,
} from "@/components/onboarding/onboarding-catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { invalidateAccountsAndDashboard } from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { accountsService } from "@/services/accounts.service";
import { ApiClientError } from "@/services/api-client";
import {
  onboardingService,
  type OnboardingGoal,
  type UserOnboardingDto,
} from "@/services/onboarding.service";

interface OnboardingWelcomeModalProps {
  open: boolean;
  userName?: string | null;
  initialGoals: OnboardingGoal[];
  onCloseForSession: () => void;
  onStartTour: () => void;
  onCompleted: (updated: UserOnboardingDto) => void;
}

const ACCOUNT_TYPE_ITEMS: Record<AccountType, string> = {
  CHECKING: "Conta corrente",
  DIGITAL: "Conta digital",
  CASH: "Carteira",
  SAVINGS: "Poupança",
  INVESTMENT: "Investimento",
};

function parseOptionalInitialBalance(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/^R\$/i, "");
  if (!cleaned) return 0;
  if (/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return Number(cleaned);
  }
  if (/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "").replace(",", "."));
  }
  return Number.NaN;
}

function getFirstName(fullName?: string | null): string {
  const first = fullName?.trim().split(/\s+/)[0];
  return first || "você";
}

export function OnboardingWelcomeModal({
  open,
  userName,
  initialGoals,
  onCloseForSession,
  onStartTour,
  onCompleted,
}: OnboardingWelcomeModalProps) {
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedGoals, setSelectedGoals] = useState<OnboardingGoal[]>(
    initialGoals.length > 0 ? initialGoals : ["CONTROL_SPENDING"],
  );
  const [accountName, setAccountName] = useState("Nubank");
  const [accountType, setAccountType] = useState<AccountType>("DIGITAL");
  const [accountInstitution, setAccountInstitution] = useState<string | null>("Nubank");
  const [accountColor, setAccountColor] = useState("#8A05BE");
  const [balanceText, setBalanceText] = useState("");
  const [createdAccountName, setCreatedAccountName] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"skip" | "createAccount" | "finish" | null>(null);

  const firstName = getFirstName(userName);
  const primaryGoalOption = ONBOARDING_GOAL_BY_VALUE.get(
    selectedGoals[0] ?? "CONTROL_SPENDING",
  );

  const toggleGoal = (goal: OnboardingGoal) => {
    setSelectedGoals((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal],
    );
  };

  const applyPreset = (preset: QuickAccountPreset) => {
    setAccountName(preset.name);
    setAccountType(preset.type);
    setAccountInstitution(preset.institution);
    setAccountColor(preset.color);
  };

  const finishWelcome = async (options: { startTourAfter?: boolean } = {}) => {
    if (busyAction) return;
    setBusyAction(options.startTourAfter ? "finish" : "skip");
    try {
      const updated = await onboardingService.updateMyOnboarding({
        primaryGoals: selectedGoals,
        markWelcomeCompleted: true,
      });
      queryClient.setQueryData(queryKeys.onboarding, updated);
      onCompleted(updated);
      onCloseForSession();
      if (options.startTourAfter) {
        onStartTour();
      }
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível salvar seu guia inicial.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateFirstAccount = async () => {
    if (busyAction) return;
    const trimmedName = accountName.trim();
    if (trimmedName.length < 2) {
      toast.error("Informe um nome com pelo menos 2 caracteres para a conta.");
      return;
    }

    const parsedBalance = parseOptionalInitialBalance(balanceText);
    if (!Number.isFinite(parsedBalance) || parsedBalance < 0) {
      toast.error("Informe um saldo inicial válido (ex.: 1500,00 ou deixe vazio).");
      return;
    }

    setBusyAction("createAccount");
    try {
      const created = await accountsService.createAccount({
        name: trimmedName,
        type: accountType,
        institution: accountInstitution,
        color: accountColor,
        initialBalance: parsedBalance,
      });
      setCreatedAccountName(created.name);
      await invalidateAccountsAndDashboard(queryClient);
      toast.success(`Conta "${created.name}" criada com sucesso!`);
      setStep(3);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível criar sua primeira conta.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busyAction) {
          void finishWelcome({ startTourAfter: false });
        }
      }}
    >
      <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto p-4 sm:p-6">
        {/* Barra segmentada de progresso */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 pr-6">
            <Badge variant="outline" className="gap-1.5 font-medium text-primary">
              <Sparkles className="size-3" aria-hidden="true" />
              Passo {step} de 3
            </Badge>
            <span className="text-xs text-muted-foreground">Configuração rápida</span>
          </div>

          <div
            aria-label={`Etapa ${step} de 3`}
            className="grid grid-cols-3 gap-1.5"
          >
            {[1, 2, 3].map((index) => (
              <span
                key={index}
                className={cn(
                  "h-1.5 rounded-full transition-colors",
                  index <= step ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {step === 1 ? (
            <motion.div
              key="step-1"
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4 pt-1"
            >
              <DialogHeader>
                <DialogTitle className="text-xl sm:text-2xl">
                  Olá, {firstName}! Como você quer usar o Minha Carteira?
                </DialogTitle>
                <DialogDescription>
                  Escolha um ou mais objetivos para personalizarmos os primeiros passos na sua Home.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ONBOARDING_GOAL_OPTIONS.map((option) => {
                  const selected = selectedGoals.includes(option.value);
                  const Icon = option.icon;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => toggleGoal(option.value)}
                      aria-pressed={selected}
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        selected
                          ? "border-primary bg-primary/8 text-foreground"
                          : "border-border bg-card hover:bg-muted/40",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                          selected
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {option.title}
                          </span>
                          {selected ? (
                            <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <DialogFooter className="flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={Boolean(busyAction)}
                  onClick={() => void finishWelcome({ startTourAfter: false })}
                  className="w-full cursor-pointer sm:w-auto"
                >
                  Pular por enquanto
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setStep(2)}
                  className="w-full cursor-pointer sm:w-auto"
                >
                  Continuar
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </DialogFooter>
            </motion.div>
          ) : null}

          {step === 2 ? (
            <motion.div
              key="step-2"
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4 pt-1"
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <Wallet className="size-5 text-primary" aria-hidden="true" />
                  Crie sua 1ª conta financeira
                </DialogTitle>
                <DialogDescription>
                  Escolha um atalho rápido ou personalize os dados para acompanhar seu saldo real.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Preenchimento rápido em 1 clique
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_ACCOUNT_PRESETS.map((preset) => {
                    const active =
                      accountName === preset.name && accountType === preset.type;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          active
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background hover:bg-muted/60",
                        )}
                      >
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: preset.color }}
                          aria-hidden="true"
                        />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="onboarding-account-name">Nome da conta</Label>
                  <Input
                    id="onboarding-account-name"
                    value={accountName}
                    maxLength={60}
                    onChange={(event) => setAccountName(event.target.value)}
                    placeholder="Ex.: Nubank, Conta Salário ou Carteira"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onboarding-account-type">Tipo</Label>
                  <Select
                    value={accountType}
                    items={ACCOUNT_TYPE_ITEMS}
                    onValueChange={(value) => {
                      if (
                        ACCOUNT_TYPE_OPTIONS.some((option) => option.value === value)
                      ) {
                        setAccountType(value as AccountType);
                      }
                    }}
                  >
                    <SelectTrigger id="onboarding-account-type" className="cursor-pointer">
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onboarding-account-balance">
                    Saldo atual (opcional)
                  </Label>
                  <Input
                    id="onboarding-account-balance"
                    inputMode="decimal"
                    value={balanceText}
                    onChange={(event) => setBalanceText(event.target.value)}
                    placeholder="0,00"
                  />
                </div>
              </div>

              <DialogFooter className="flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={Boolean(busyAction)}
                    onClick={() => setStep(1)}
                    className="w-full cursor-pointer sm:w-auto"
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Voltar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={Boolean(busyAction)}
                    onClick={() => setStep(3)}
                    className="w-full cursor-pointer sm:w-auto"
                  >
                    Criar depois
                  </Button>
                </div>

                <Button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleCreateFirstAccount()}
                  className="w-full cursor-pointer sm:w-auto"
                >
                  {busyAction === "createAccount" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Criando conta...
                    </>
                  ) : (
                    <>
                      Criar conta e continuar
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
              </DialogFooter>
            </motion.div>
          ) : null}

          {step === 3 ? (
            <motion.div
              key="step-3"
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4 pt-1"
            >
              <DialogHeader>
                <DialogTitle className="text-xl sm:text-2xl">
                  Tudo pronto para começar!
                </DialogTitle>
                <DialogDescription>
                  {primaryGoalOption?.homeSummary ??
                    "Organizamos uma trilha personalizada na sua Visão Geral."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 rounded-2xl border border-border/80 bg-muted/35 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Objetivos selecionados:
                  </span>
                  {selectedGoals.length > 0 ? (
                    selectedGoals.map((goal) => (
                      <Badge key={goal} variant="secondary">
                        {ONBOARDING_GOAL_BY_VALUE.get(goal)?.title ?? goal}
                      </Badge>
                    ))
                  ) : (
                    <Badge variant="outline">Trilha padrão</Badge>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  {createdAccountName ? (
                    <>
                      Sua conta <strong className="text-foreground">{createdAccountName}</strong>{" "}
                      já foi cadastrada e aparece no seu resumo financeiro.
                    </>
                  ) : (
                    "Você poderá adicionar sua primeira conta financeira a qualquer momento pelo menu Contas ou pelo guia na Home."
                  )}
                </p>
              </div>

              <DialogFooter className="flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(busyAction)}
                  onClick={() => void finishWelcome({ startTourAfter: false })}
                  className="w-full cursor-pointer sm:w-auto"
                >
                  Ir para minha Home
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void finishWelcome({ startTourAfter: true })}
                  className="w-full cursor-pointer sm:w-auto"
                >
                  {busyAction === "finish" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Preparando tour...
                    </>
                  ) : (
                    <>
                      <Compass className="size-4" aria-hidden="true" />
                      Fazer tour rápido (45s)
                    </>
                  )}
                </Button>
              </DialogFooter>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
