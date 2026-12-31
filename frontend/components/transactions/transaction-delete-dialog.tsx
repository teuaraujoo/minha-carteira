"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";

import { formatDisplayCurrency } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiClientError } from "@/services/api-client";
import {
  transactionsService,
  type TransactionDeletionImpactDto,
  type TransactionDto,
} from "@/services/transactions.service";

interface TransactionDeleteDialogProps {
  transaction: TransactionDto | null;
  hideValues: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

interface ImpactFetchState {
  transactionId: string;
  data: TransactionDeletionImpactDto | null;
  error: string | null;
}

export function TransactionDeleteDialog({
  transaction,
  hideValues,
  onOpenChange,
  onDeleted,
}: TransactionDeleteDialogProps) {
  const [impactState, setImpactState] = useState<ImpactFetchState | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const open = Boolean(transaction);

  useEffect(() => {
    if (!transaction) return;

    let active = true;
    const targetTransactionId = transaction.id;

    transactionsService
      .getDeletionImpact(targetTransactionId)
      .then((data) => {
        if (!active) return;
        setImpactState({ transactionId: targetTransactionId, data, error: null });
      })
      .catch((error) => {
        if (!active) return;
        setImpactState({
          transactionId: targetTransactionId,
          data: null,
          error:
            error instanceof ApiClientError
              ? error.message
              : "Não foi possível verificar os vínculos desta transação.",
        });
      });

    return () => {
      active = false;
    };
  }, [transaction]);

  const isCurrentImpact = Boolean(
    transaction && impactState?.transactionId === transaction.id,
  );
  const isLoadingImpact = Boolean(transaction) && !isCurrentImpact;
  const impact = isCurrentImpact ? (impactState?.data ?? null) : null;
  const impactError = isCurrentImpact ? (impactState?.error ?? null) : null;

  const linked = impact?.linkedContribution ?? null;
  const canConfirmDelete =
    !isLoadingImpact && !isDeleting && !impactError && Boolean(impact?.canDelete);

  const handleConfirm = async () => {
    if (!transaction || !canConfirmDelete) return;
    setIsDeleting(true);
    try {
      await transactionsService.deleteTransaction(transaction.id);
      if (linked?.targetType === "GOAL") {
        toast.success(
          `Transação "${transaction.description}" excluída e estornada da meta.`,
        );
      } else if (linked?.targetType === "GROUP") {
        toast.success(
          `Transação "${transaction.description}" excluída e estornada do grupo.`,
        );
      } else {
        toast.success(`Transação "${transaction.description}" excluída.`);
      }
      onDeleted();
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível excluir a transação.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmButtonLabel = isDeleting
    ? "Excluindo..."
    : linked?.targetType === "GOAL"
      ? "Excluir e estornar da meta"
      : linked?.targetType === "GROUP"
        ? "Excluir e estornar do grupo"
        : "Excluir transação";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isDeleting) {
          onOpenChange(false);
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir transação?</DialogTitle>
          <DialogDescription>
            Você está prestes a excluir a transação{" "}
            <strong>{transaction?.description ?? ""}</strong>
            {transaction ? (
              <>
                {" "}
                ({formatDisplayCurrency(transaction.amount, hideValues)})
              </>
            ) : null}
            .
          </DialogDescription>
        </DialogHeader>

        {isLoadingImpact ? (
          <p className="rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground">
            Verificando vínculos com metas e grupos...
          </p>
        ) : impactError ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-xs text-destructive"
          >
            {impactError}
          </p>
        ) : impact && !impact.canDelete ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Exclusão bloqueada</p>
              <p>
                {impact.blockReason ??
                  "Não é possível excluir uma transação vinculada a um grupo já encerrado."}
              </p>
              {linked ? (
                <p className="text-destructive/90">
                  Grupo vinculado: <strong>{linked.targetName}</strong>.
                </p>
              ) : null}
            </div>
          </div>
        ) : linked?.targetType === "GOAL" ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold">Impacto na meta financeira</p>
              <p>
                O valor de{" "}
                <strong>{formatDisplayCurrency(linked.amount, hideValues)}</strong>{" "}
                será retirado da meta <strong>&ldquo;{linked.targetName}&rdquo;</strong>{" "}
                e registrado como um <strong>estorno (down)</strong> no histórico da
                meta.
              </p>
              {linked.goalRemainsCompleted ? (
                <p className="font-medium">
                  Esta meta já foi marcada como concluída e permanecerá concluída mesmo
                  após a retirada do valor.
                </p>
              ) : null}
            </div>
          </div>
        ) : linked?.targetType === "GROUP" ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold">Impacto no grupo financeiro</p>
              <p>
                O valor de{" "}
                <strong>{formatDisplayCurrency(linked.amount, hideValues)}</strong>{" "}
                será retirado do grupo{" "}
                <strong>&ldquo;{linked.targetName}&rdquo;</strong> e registrado como um{" "}
                <strong>estorno (down)</strong> visível no histórico do grupo.
              </p>
            </div>
          </div>
        ) : impact ? (
          <p className="rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground">
            {transaction?.status === "CONFIRMED"
              ? "Esta transação será removida da listagem e o saldo da conta vinculada será estornado."
              : "Esta transação pendente será removida da listagem sem alterar o saldo da conta."}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            autoFocus
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          {!impact || impact.canDelete ? (
            <Button
              type="button"
              variant="destructive"
              loading={isDeleting}
              loadingText="Excluindo..."
              disabled={!canConfirmDelete}
              onClick={handleConfirm}
              className="w-full sm:w-auto"
            >
              {confirmButtonLabel}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
