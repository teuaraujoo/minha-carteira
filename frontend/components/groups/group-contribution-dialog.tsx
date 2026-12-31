"use client";

import { useMemo, useState, type FormEvent } from "react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { parseCurrencyInput } from "@/lib/currency-input";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { AccountDto } from "@/services/accounts.service";
import type { CreateContributionPayload } from "@/services/groups.service";

interface GroupContributionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountDto[];
  submitting: boolean;
  onSubmit: (payload: CreateContributionPayload) => Promise<void>;
}

export function GroupContributionDialog({
  open,
  onOpenChange,
  accounts,
  submitting,
  onSubmit,
}: GroupContributionDialogProps) {
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const accountItems = useMemo(
    () => Object.fromEntries(accounts.map((acc) => [acc.id, acc.name])),
    [accounts],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const numericAmount = parseCurrencyInput(amount);
    if (!accountId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }

    await onSubmit({
      accountId,
      amount: Math.round(numericAmount * 100) / 100,
      description: description.trim() || null,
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
            O valor será debitado da conta financeira selecionada e registrado como uma transação na sua carteira.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Conta de origem</Label>
            <Select value={accountId} items={accountItems} onValueChange={(val) => setAccountId(val ?? "")}>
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

          <div className="space-y-1.5">
            <Label htmlFor="contrib-amount">Valor</Label>
            <CurrencyInput
              id="contrib-amount"
              value={amount}
              onValueChange={setAmount}
              allowEmpty
              placeholder="0,00"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contrib-description">Descrição (opcional)</Label>
            <Input
              id="contrib-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Aporte mensal"
              maxLength={160}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              loading={submitting}
              loadingText="Registrando..."
              disabled={!accountId || !amount}
            >
              Confirmar contribuição
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
