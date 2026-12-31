"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowLeftRight, BookmarkCheck } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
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
import { parseCurrencyInput } from "@/lib/currency-input";
import { formatCurrencyBRL } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { AccountDto } from "@/services/accounts.service";
import type {
  CreateGoalContributionPayload,
  GoalContributionMode,
} from "@/services/goals.service";

interface GoalContributionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountDto[];
  submitting: boolean;
  onSubmit: (payload: CreateGoalContributionPayload) => Promise<void>;
}

const MODE_OPTIONS: Array<{
  value: GoalContributionMode;
  label: string;
  description: string;
  icon: typeof ArrowDownLeft;
}> = [
  {
    value: "EXPENSE",
    label: "Despesa em conta",
    description:
      "Debita o valor da conta escolhida e registra uma despesa confirmada.",
    icon: ArrowDownLeft,
  },
  {
    value: "TRANSFER",
    label: "Transferência entre contas",
    description:
      "Move o valor da conta de origem para a conta de destino (ex.: reserva).",
    icon: ArrowLeftRight,
  },
  {
    value: "RECORD_ONLY",
    label: "Somente registro na meta",
    description:
      "Atualiza o progresso da meta sem alterar o saldo de nenhuma conta.",
    icon: BookmarkCheck,
  },
];

export function GoalContributionDialog(props: GoalContributionDialogProps) {
  return <GoalContributionDialogInner key={String(props.open)} {...props} />;
}

function GoalContributionDialogInner({
  open,
  onOpenChange,
  accounts,
  submitting,
  onSubmit,
}: GoalContributionDialogProps) {
  const [mode, setMode] = useState<GoalContributionMode>("EXPENSE");
  const [accountId, setAccountId] = useState("");
  const [destinationAccountId, setDestinationAccountId] = useState("");
  const [referenceAccountId, setReferenceAccountId] = useState("NONE");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [contributedAt, setContributedAt] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const resolvedAccountId = useMemo(() => {
    if (accountId && accounts.some((acc) => acc.id === accountId)) {
      return accountId;
    }
    return accounts[0]?.id ?? "";
  }, [accountId, accounts]);

  const destinationAccounts = useMemo(
    () => accounts.filter((acc) => acc.id !== resolvedAccountId),
    [accounts, resolvedAccountId],
  );

  const resolvedDestinationAccountId = useMemo(() => {
    if (
      destinationAccountId &&
      destinationAccounts.some((acc) => acc.id === destinationAccountId)
    ) {
      return destinationAccountId;
    }
    return destinationAccounts[0]?.id ?? "";
  }, [destinationAccountId, destinationAccounts]);

  const accountItems = useMemo(
    () =>
      Object.fromEntries(
        accounts.map((acc) => [
          acc.id,
          `${acc.name} (${formatCurrencyBRL(acc.currentBalance)})`,
        ]),
      ),
    [accounts],
  );

  const destinationAccountItems = useMemo(
    () =>
      Object.fromEntries(
        destinationAccounts.map((acc) => [
          acc.id,
          `${acc.name} (${formatCurrencyBRL(acc.currentBalance)})`,
        ]),
      ),
    [destinationAccounts],
  );

  const resolvedReferenceAccountId = useMemo(() => {
    if (
      referenceAccountId !== "NONE" &&
      accounts.some((acc) => acc.id === referenceAccountId)
    ) {
      return referenceAccountId;
    }
    return "NONE";
  }, [referenceAccountId, accounts]);

  const referenceAccountItems = useMemo(
    () => ({
      NONE: "Nenhuma conta",
      ...Object.fromEntries(
        accounts.map((acc) => [
          acc.id,
          acc.type === "INVESTMENT"
            ? `${acc.name} · Investimento (${formatCurrencyBRL(acc.currentBalance)})`
            : `${acc.name} (${formatCurrencyBRL(acc.currentBalance)})`,
        ]),
      ),
    }),
    [accounts],
  );

  const activeModeOption =
    MODE_OPTIONS.find((item) => item.value === mode) ?? MODE_OPTIONS[0];

  const isSubmitDisabled =
    (mode === "EXPENSE" && accounts.length === 0) ||
    (mode === "TRANSFER" && accounts.length < 2);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const numericAmount = parseCurrencyInput(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Informe um valor de contribuição válido maior que zero.");
      return;
    }

    if (mode !== "RECORD_ONLY" && !resolvedAccountId) {
      toast.error("Selecione uma conta financeira de origem.");
      return;
    }

    if (mode === "TRANSFER") {
      if (!resolvedDestinationAccountId) {
        toast.error("Selecione a conta de destino da transferência.");
        return;
      }
      if (resolvedDestinationAccountId === resolvedAccountId) {
        toast.error("A conta de destino deve ser diferente da conta de origem.");
        return;
      }
    }

    await onSubmit({
      mode,
      accountId:
        mode === "RECORD_ONLY"
          ? resolvedReferenceAccountId === "NONE"
            ? null
            : resolvedReferenceAccountId
          : resolvedAccountId,
      destinationAccountId:
        mode === "TRANSFER" ? resolvedDestinationAccountId : null,
      amount: Math.round(numericAmount * 100) / 100,
      description: description.trim() || null,
      contributedAt: contributedAt
        ? new Date(`${contributedAt}T12:00:00.000Z`).toISOString()
        : undefined,
    });

    setAmount("");
    setDescription("");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar contribuição</DialogTitle>
          <DialogDescription>{activeModeOption.description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <Label>Modo do aporte</Label>
            <div
              role="radiogroup"
              aria-label="Modo do aporte"
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              {MODE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = mode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMode(option.value)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-colors sm:flex-col sm:items-start sm:gap-1.5",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      selected
                        ? "border-[#015363] bg-teal-500/12 text-[#015363] dark:border-[#00C7C4] dark:text-[#00C7C4]"
                        : "border-border bg-muted/35 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="leading-snug">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {mode !== "RECORD_ONLY" ? (
            <div
              className={cn(
                "grid grid-cols-1 gap-3",
                mode === "TRANSFER" && "sm:grid-cols-2",
              )}
            >
              <div className="space-y-1.5">
                <Label>Conta de origem</Label>
                <Select
                  value={resolvedAccountId}
                  items={accountItems}
                  onValueChange={(value) => {
                    if (typeof value === "string") {
                      setAccountId(value);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Selecionar conta de origem">
                    <SelectValue placeholder="Selecione uma conta ativa" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.name} ({formatCurrencyBRL(acc.currentBalance)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {accounts.length === 0 ? (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Nenhuma conta ativa encontrada. Você pode usar o modo
                    &ldquo;Somente registro na meta&rdquo;.
                  </p>
                ) : null}
              </div>

              {mode === "TRANSFER" ? (
                <div className="space-y-1.5">
                  <Label>Conta de destino</Label>
                  <Select
                    value={resolvedDestinationAccountId}
                    items={destinationAccountItems}
                    onValueChange={(value) => {
                      if (typeof value === "string") {
                        setDestinationAccountId(value);
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Selecionar conta de destino">
                      <SelectValue placeholder="Selecione a conta de destino" />
                    </SelectTrigger>
                    <SelectContent>
                      {destinationAccounts.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id}>
                          {acc.name} ({formatCurrencyBRL(acc.currentBalance)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {destinationAccounts.length === 0 ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Cadastre ao menos duas contas ativas para transferir entre
                      contas.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <Label>Conta de referência (opcional)</Label>
                <Select
                  value={resolvedReferenceAccountId}
                  items={referenceAccountItems}
                  onValueChange={(value) => {
                    if (typeof value === "string") {
                      setReferenceAccountId(value);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Selecionar conta de referência opcional">
                    <SelectValue placeholder="Nenhuma conta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Nenhuma conta</SelectItem>
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        <span className="inline-flex items-center gap-1.5">
                          <span>{acc.name}</span>
                          {acc.type === "INVESTMENT" ? (
                            <Badge
                              variant="outline"
                              className="border-[#015363]/30 bg-teal-500/10 px-1.5 py-0 text-[10px] text-[#015363] dark:border-[#00C7C4]/30 dark:text-[#00C7C4]"
                            >
                              Investimento
                            </Badge>
                          ) : null}
                          <span className="text-muted-foreground">
                            ({formatCurrencyBRL(acc.currentBalance)})
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="rounded-xl border border-border/80 bg-muted/35 px-3 py-2.5 text-xs text-muted-foreground">
                O saldo da conta selecionada <strong>não</strong> será debitado
                e nenhuma transação financeira será criada.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="goal-contrib-amount">Valor</Label>
              <CurrencyInput
                id="goal-contrib-amount"
                value={amount}
                onValueChange={setAmount}
                allowEmpty
                placeholder="0,00"
                required
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="goal-contrib-date">Data</Label>
              <Input
                id="goal-contrib-date"
                type="date"
                className="text-base md:text-sm"
                value={contributedAt}
                onChange={(e) => setContributedAt(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="goal-contrib-desc">Observação (opcional)</Label>
            <Input
              id="goal-contrib-desc"
              className="text-base md:text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Aporte mensal"
              maxLength={160}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="cursor-pointer"
              loading={submitting}
              loadingText="Registrando..."
              disabled={isSubmitDisabled}
            >
              Confirmar contribuição
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
