"use client";

import { useMemo, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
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
import type { AccountDto } from "@/services/accounts.service";
import type { CreateGoalContributionPayload } from "@/services/goals.service";

interface GoalContributionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountDto[];
  submitting: boolean;
  onSubmit: (payload: CreateGoalContributionPayload) => Promise<void>;
}

export function GoalContributionDialog({
  open,
  onOpenChange,
  accounts,
  submitting,
  onSubmit,
}: GoalContributionDialogProps) {
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [contributedAt, setContributedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const accountItems = useMemo(
    () => Object.fromEntries(accounts.map((acc) => [acc.id, acc.name])),
    [accounts],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const numericAmount = parseCurrencyInput(amount);
    if (!accountId) {
      toast.error("Selecione uma conta financeira de origem.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Informe um valor de contribuição válido maior que zero.");
      return;
    }

    await onSubmit({
      accountId,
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar contribuição</DialogTitle>
          <DialogDescription>
            O valor será debitado da conta selecionada e registrado automaticamente como uma despesa confirmada.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Conta de origem</Label>
            <Select value={accountId} items={accountItems} onValueChange={(value) => setAccountId(value ?? "")}>
              <SelectTrigger>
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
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
            <div className="space-y-1.5">
              <Label htmlFor="goal-contrib-date">Data</Label>
              <Input
                id="goal-contrib-date"
                type="date"
                value={contributedAt}
                onChange={(e) => setContributedAt(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="goal-contrib-desc">Observação (opcional)</Label>
            <Input
              id="goal-contrib-desc"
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
              disabled={accounts.length === 0}
            >
              Confirmar contribuição
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
