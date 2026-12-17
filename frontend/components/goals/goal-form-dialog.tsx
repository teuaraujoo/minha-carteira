"use client";

import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import {
  GOAL_COLOR_OPTIONS,
  GOAL_ICON_OPTIONS,
} from "@/components/goals/goal-catalog";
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
import { formatCurrencyBRL } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type {
  CreateGoalPayload,
  GoalSummaryDto,
  UpdateGoalPayload,
} from "@/services/goals.service";

interface GoalFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingGoal?: GoalSummaryDto | null;
  reopening?: boolean;
  submitting: boolean;
  onSubmitCreate: (payload: CreateGoalPayload) => Promise<void>;
  onSubmitUpdate?: (payload: UpdateGoalPayload) => Promise<void>;
}

export function GoalFormDialog(props: GoalFormDialogProps) {
  const formKey = `${props.editingGoal?.id ?? "new"}-${props.reopening ? "reopen" : "edit"}-${props.open}`;
  return <GoalFormDialogInner key={formKey} {...props} />;
}

function GoalFormDialogInner({
  open,
  onOpenChange,
  editingGoal,
  reopening = false,
  submitting,
  onSubmitCreate,
  onSubmitUpdate,
}: GoalFormDialogProps) {
  const [name, setName] = useState(editingGoal?.name ?? "");
  const [description, setDescription] = useState(editingGoal?.description ?? "");
  const [targetAmount, setTargetAmount] = useState(
    editingGoal?.targetAmount !== null && editingGoal?.targetAmount !== undefined
      ? String(editingGoal.targetAmount)
      : "",
  );
  const [targetDate, setTargetDate] = useState(
    editingGoal?.targetDate ? editingGoal.targetDate.slice(0, 10) : "",
  );
  const [color, setColor] = useState<string>(editingGoal?.color ?? GOAL_COLOR_OPTIONS[0].value);
  const [icon, setIcon] = useState<string>(editingGoal?.icon ?? GOAL_ICON_OPTIONS[0].value);

  const wasTargetReached = Boolean(
    editingGoal &&
      editingGoal.targetAmount !== null &&
      editingGoal.currentAmount >= editingGoal.targetAmount,
  );

  const parsedPreviewAmount = targetAmount.trim()
    ? Number(targetAmount.replace(",", "."))
    : null;

  const willAutoCompleteOnEdit = Boolean(
    editingGoal &&
      !wasTargetReached &&
      parsedPreviewAmount !== null &&
      Number.isFinite(parsedPreviewAmount) &&
      parsedPreviewAmount > 0 &&
      parsedPreviewAmount <= editingGoal.currentAmount,
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    let parsedTarget: number | null = null;
    if (targetAmount.trim()) {
      const numeric = Number(targetAmount.replace(",", "."));
      if (!Number.isFinite(numeric) || numeric <= 0) {
        toast.error("Informe um valor-alvo válido maior que zero.");
        return;
      }
      parsedTarget = Math.round(numeric * 100) / 100;
    }

    if (
      editingGoal &&
      (reopening || (wasTargetReached && parsedTarget !== editingGoal.targetAmount)) &&
      wasTargetReached &&
      (parsedTarget === null || parsedTarget <= editingGoal.currentAmount)
    ) {
      toast.error(
        `Para reabrir uma meta já atingida, defina um valor-alvo maior que ${formatCurrencyBRL(editingGoal.currentAmount)}.`,
      );
      return;
    }

    const parsedDate = targetDate.trim() ? targetDate.trim() : null;

    if (editingGoal && onSubmitUpdate) {
      await onSubmitUpdate({
        name: name.trim(),
        description: description.trim() || null,
        color,
        icon,
        targetAmount: parsedTarget,
        targetDate: parsedDate,
        ...(reopening ? { status: "ACTIVE" } : {}),
      });
      return;
    }

    await onSubmitCreate({
      name: name.trim(),
      description: description.trim() || null,
      color,
      icon,
      targetAmount: parsedTarget,
      targetDate: parsedDate,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {reopening
              ? "Reabrir meta"
              : editingGoal
                ? "Editar meta"
                : "Nova meta individual"}
          </DialogTitle>
          <DialogDescription>
            {reopening
              ? `Esta meta já atingiu ${formatCurrencyBRL(editingGoal?.currentAmount ?? 0)}. Defina um novo valor-alvo maior para continuar.`
              : editingGoal
                ? "Atualize os detalhes e o objetivo da sua meta."
                : "Defina um objetivo financeiro privado e acompanhe sua evolução."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="goal-name">Nome da meta</Label>
            <Input
              id="goal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Reserva de Emergência"
              required
              minLength={2}
              maxLength={80}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="goal-description">Descrição (opcional)</Label>
            <Input
              id="goal-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes do objetivo"
              maxLength={255}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="goal-target-amount">
                Valor-alvo em R$ {reopening && wasTargetReached ? "(obrigatório)" : "(opcional)"}
              </Label>
              <Input
                id="goal-target-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="Ex: 5000.00"
                required={reopening && wasTargetReached}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-target-date">Data-alvo (opcional)</Label>
              <Input
                id="goal-target-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>

          {willAutoCompleteOnEdit && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              Como o novo valor-alvo é menor ou igual ao total já acumulado (
              {formatCurrencyBRL(editingGoal?.currentAmount ?? 0)}), a meta será marcada como{" "}
              <strong>Concluída</strong> imediatamente.
            </div>
          )}

          <div className="space-y-2">
            <Label>Cor de destaque</Label>
            <div className="flex flex-wrap gap-2">
              {GOAL_COLOR_OPTIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  title={item.label}
                  aria-label={`Cor ${item.label}`}
                  onClick={() => setColor(item.value)}
                  className={cn(
                    "size-7 rounded-full border-2 transition-transform",
                    color === item.value
                      ? "scale-110 border-foreground ring-2 ring-ring"
                      : "border-transparent hover:scale-105",
                  )}
                  style={{ backgroundColor: item.value }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Ícone</Label>
            <div className="grid grid-cols-5 gap-2">
              {GOAL_ICON_OPTIONS.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setIcon(value)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-lg border p-2 text-xs transition-colors",
                    icon === value
                      ? "border-[#00C7C4] bg-[#00C7C4]/10 text-foreground"
                      : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="size-4" />
                  <span className="truncate text-[11px]">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Salvando..."
                : reopening
                  ? "Reabrir meta"
                  : editingGoal
                    ? "Salvar alterações"
                    : "Criar meta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
