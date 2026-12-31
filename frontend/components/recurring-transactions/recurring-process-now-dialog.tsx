"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Info, Play } from "lucide-react";
import toast from "react-hot-toast";

import {
  formatCivilDate,
  previewNextOccurrenceDate,
} from "@/components/recurring-transactions/recurring-catalog";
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
import { formatDisplayCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { AccountDto } from "@/services/accounts.service";
import { ApiClientError } from "@/services/api-client";
import type { CategoryDto } from "@/services/categories.service";
import {
  recurringTransactionsService,
  type ProcessRecurringTransactionNowResult,
  type RecurringTransactionDto,
} from "@/services/recurring-transactions.service";

interface RecurringProcessNowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recurring: RecurringTransactionDto | null;
  account?: AccountDto;
  destinationAccount?: AccountDto;
  category?: CategoryDto;
  hideValues: boolean;
  onProcessed: (result: ProcessRecurringTransactionNowResult) => void;
}

export function RecurringProcessNowDialog({
  open,
  onOpenChange,
  recurring,
  account,
  destinationAccount,
  category,
  hideValues,
  onProcessed,
}: RecurringProcessNowDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!recurring) return null;

  const isIncome = recurring.type === "INCOME";
  const isTransfer = recurring.type === "TRANSFER";
  const accountActive = Boolean(account && account.status === "ACTIVE");
  const destinationActive =
    !isTransfer ||
    Boolean(destinationAccount && destinationAccount.status === "ACTIVE");
  const canProcess = accountActive && destinationActive;
  const pendingOccurrenceDate = recurring.pendingOccurrenceDate ?? null;
  const hasPendingOccurrence = pendingOccurrenceDate !== null;
  const targetOccurrenceDate = pendingOccurrenceDate ?? recurring.nextRunDate;
  const candidateNext = previewNextOccurrenceDate({
    frequency: recurring.frequency,
    interval: recurring.interval,
    startDate: recurring.startDate,
    currentOccurrenceDate: recurring.nextRunDate,
  });
  const willCloseRule =
    !hasPendingOccurrence &&
    recurring.endDate !== null &&
    candidateNext > recurring.endDate;

  const handleConfirm = async () => {
    if (isSubmitting || !canProcess) return;
    setIsSubmitting(true);
    try {
      const result = await recurringTransactionsService.processNow(recurring.id);
      toast.success(
        hasPendingOccurrence
          ? `Ocorrência pendente de "${recurring.name}" confirmada e saldo atualizado.`
          : `Ocorrência de "${recurring.name}" confirmada e saldo atualizado.`,
      );
      onOpenChange(false);
      onProcessed(result);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível processar esta recorrência agora.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSubmitting) {
          onOpenChange(false);
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            {isTransfer ? (
              <Badge
                variant="outline"
                className="border-[#015363]/30 bg-teal-500/12 text-[#015363] dark:border-[#00C7C4]/30 dark:text-[#00C7C4]"
              >
                Transferência
              </Badge>
            ) : (
              <Badge variant={isIncome ? "success" : "destructive"}>
                {isIncome ? "Receita" : "Despesa"}
              </Badge>
            )}
            <Badge variant="outline" className="gap-1">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Lançamento confirmado
            </Badge>
          </div>
          <DialogTitle className="pt-1">
            {hasPendingOccurrence
              ? "Confirmar ocorrência pendente agora?"
              : "Processar ocorrência agora?"}
          </DialogTitle>
          <DialogDescription>
            {hasPendingOccurrence ? (
              <>
                A ocorrência pendente de{" "}
                <strong className="text-foreground">{recurring.name}</strong> será
                efetivada como confirmada hoje com impacto imediato no saldo, sem
                gerar duplicidade.
              </>
            ) : (
              <>
                Confirme para lançar imediatamente a ocorrência atual de{" "}
                <strong className="text-foreground">{recurring.name}</strong> com
                impacto direto no saldo da conta.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Resumo financeiro e de agenda */}
          <dl className="grid grid-cols-1 gap-2.5 rounded-2xl border border-border/80 bg-muted/35 p-3.5 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-[11px] font-medium text-muted-foreground">
                Valor do lançamento
              </dt>
              <dd
                className={cn(
                  "mt-0.5 text-base font-bold tabular-nums",
                  isTransfer
                    ? "text-[#015363] dark:text-[#00C7C4]"
                    : isIncome
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400",
                )}
              >
                {isTransfer ? "" : isIncome ? "+ " : "- "}
                {formatDisplayCurrency(recurring.amount, hideValues)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[11px] font-medium text-muted-foreground">
                {isTransfer ? "Contas impactadas" : "Conta impactada"}
              </dt>
              <dd className="mt-0.5 truncate text-sm font-medium text-foreground">
                {account?.name ?? "Conta removida"}
                {account && account.status !== "ACTIVE" ? " (Inativa)" : ""}
                {isTransfer
                  ? ` → ${destinationAccount?.name ?? "Conta removida"}${
                      destinationAccount &&
                      destinationAccount.status !== "ACTIVE"
                        ? " (Inativa)"
                        : ""
                    }`
                  : ""}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[11px] font-medium text-muted-foreground">
                {hasPendingOccurrence
                  ? "Ocorrência pendente"
                  : "Ocorrência processada"}
              </dt>
              <dd className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
                {formatCivilDate(targetOccurrenceDate)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[11px] font-medium text-muted-foreground">
                Categoria aplicada
              </dt>
              <dd className="mt-0.5 truncate text-xs font-medium text-foreground">
                {category && category.status === "ACTIVE"
                  ? category.name
                  : "Sem categoria"}
              </dd>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <dt className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <CalendarClock className="size-3 shrink-0" aria-hidden="true" />
                Agenda após processamento
              </dt>
              <dd className="mt-0.5 text-xs font-semibold text-primary">
                {hasPendingOccurrence
                  ? `A transação pendente será confirmada e a próxima ocorrência permanece em ${formatCivilDate(recurring.nextRunDate)}.`
                  : willCloseRule
                    ? "Regra atingirá a data final e será marcada como Encerrada."
                    : `Próxima ocorrência passará para ${formatCivilDate(candidateNext)}.`}
              </dd>
            </div>
          </dl>

          <div className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-background/70 p-3 text-xs text-muted-foreground">
            <Info
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              {hasPendingOccurrence ? (
                <>
                  A transação pendente será atualizada para a data de hoje com
                  status <strong className="text-foreground">Confirmada</strong>,
                  atualizando imediatamente o saldo da conta vinculada.
                </>
              ) : (
                <>
                  A transação será registrada com a data de hoje e status{" "}
                  <strong className="text-foreground">Confirmada</strong>,
                  atualizando imediatamente o saldo da conta vinculada.
                </>
              )}
            </p>
          </div>

          {!canProcess ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {isTransfer
                ? "Esta transferência recorrente não pode ser processada enquanto as contas de origem e destino não estiverem ativas."
                : "Esta regra não pode ser processada manualmente enquanto não estiver vinculada a uma conta ativa."}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            loading={isSubmitting}
            loadingText="Processando..."
            disabled={!canProcess}
            onClick={handleConfirm}
            className="w-full sm:w-auto"
          >
            <Play className="size-3.5" aria-hidden="true" />
            Confirmar processamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
