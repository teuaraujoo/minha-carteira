"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Info, Loader2, Users } from "lucide-react";
import { GROUP_ICON_OPTIONS } from "@/components/groups/group-catalog";
import { Button } from "@/components/ui/button";
import { IconPicker } from "@/components/ui/icon-picker";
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
import { ApiClientError } from "@/services/api-client";
import { friendshipsService, type FriendshipDto } from "@/services/friendships.service";
import type { GoalDetailDto } from "@/services/goals.service";
import { groupsService } from "@/services/groups.service";

const MAX_MONETARY_AMOUNT = 999_999_999_999.99;

interface ConvertGoalToGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: GoalDetailDto;
}

export function ConvertGoalToGroupDialog(props: ConvertGoalToGroupDialogProps) {
  const modalKey = `${props.goal.id}-${props.open}`;
  return <ConvertGoalToGroupDialogInner key={modalKey} {...props} />;
}

function ConvertGoalToGroupDialogInner({
  open,
  onOpenChange,
  goal,
}: ConvertGoalToGroupDialogProps) {
  const router = useRouter();
  const [name, setName] = useState(goal.name);
  const [description, setDescription] = useState(goal.description ?? "");
  const [icon, setIcon] = useState<string>(goal.icon ?? GROUP_ICON_OPTIONS[0].key);
  const [targetAmount, setTargetAmount] = useState(
    goal.targetAmount !== null ? String(goal.targetAmount) : "",
  );
  const [targetDate, setTargetDate] = useState(
    goal.targetDate ? goal.targetDate.slice(0, 10) : "",
  );
  const [friends, setFriends] = useState<FriendshipDto[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(open);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;

    friendshipsService
      .listFriends(1, 50)
      .then((res) => {
        if (active) {
          setFriends(res.items);
        }
      })
      .catch(() => {
        if (active) {
          setFriends([]);
        }
      })
      .finally(() => {
        if (active) {
          setLoadingFriends(false);
        }
      });

    return () => {
      active = false;
    };
  }, [open]);

  function toggleFriend(friendId: string) {
    setSelectedFriendIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId],
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setFormError("O nome do grupo deve ter entre 2 e 80 caracteres.");
      return;
    }

    const trimmedDesc = description.trim();
    if (trimmedDesc.length > 255) {
      setFormError("A descrição do grupo deve ter no máximo 255 caracteres.");
      return;
    }

    const normalizedAmountText = targetAmount.trim().replace(",", ".");
    let parsedGoal: number | null = null;

    if (normalizedAmountText.length > 0) {
      const candidate = Number(normalizedAmountText);
      if (
        !Number.isFinite(candidate) ||
        candidate <= 0 ||
        candidate > MAX_MONETARY_AMOUNT ||
        Math.abs(candidate * 100 - Math.round(candidate * 100)) >= 1e-6
      ) {
        setFormError(
          "Informe um valor-alvo positivo válido com no máximo 2 casas decimais.",
        );
        return;
      }
      parsedGoal = candidate;
    }

    if (goal.status === "COMPLETED") {
      if (
        parsedGoal === null ||
        parsedGoal <= goal.currentAmount ||
        (goal.targetAmount !== null && parsedGoal <= goal.targetAmount)
      ) {
        setFormError(
          "Para converter uma meta concluída em grupo, informe um valor-alvo maior que o valor acumulado.",
        );
        return;
      }
    } else if (
      goal.currentAmount > 0 &&
      parsedGoal !== null &&
      parsedGoal <= goal.currentAmount
    ) {
      setFormError("O valor-alvo do grupo deve ser maior que o valor já acumulado na meta.");
      return;
    }

    const trimmedDate = targetDate.trim();

    try {
      setSubmitting(true);
      const created = await groupsService.createGroupFromGoal({
        goalId: goal.id,
        name: trimmedName,
        description: trimmedDesc.length > 0 ? trimmedDesc : null,
        icon,
        goal: parsedGoal,
        targetDate: trimmedDate.length > 0 ? trimmedDate : null,
        inviteeIds: selectedFriendIds,
      });

      toast.success("Grupo criado a partir da meta com sucesso!");
      onOpenChange(false);
      router.push(`/groups/${encodeURIComponent(created.id)}`);
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : "Erro ao transformar a meta em grupo.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-5 overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="size-5 text-[#015363] dark:text-[#00C7C4]" />
            Transformar meta em grupo
          </DialogTitle>
          <DialogDescription>
            Converta este objetivo individual em um grupo compartilhado com seus amigos.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-[#00C7C4]/35 bg-[#00C7C4]/10 p-3.5 text-sm text-foreground">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-[#015363] dark:text-[#00C7C4]" />
            <div className="space-y-1 text-xs leading-relaxed">
              <p>
                {goal.currentAmount > 0 ? (
                  <>
                    <strong className="tabular-nums">
                      {formatCurrencyBRL(goal.currentAmount)}
                    </strong>{" "}
                    já acumulados entrarão como sua contribuição inicial no grupo,{" "}
                    <strong>sem debitar novamente sua conta</strong>.
                  </>
                ) : (
                  <>
                    Esta meta ainda não possui aportes; o grupo será criado com saldo inicial{" "}
                    <strong className="tabular-nums">R$ 0,00</strong>.
                  </>
                )}
              </p>
              <p className="text-muted-foreground">
                A meta pessoal passará para o status <strong>Convertida</strong> (somente leitura)
                com acesso direto para o novo grupo.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="convert-goal-name">Nome do grupo</Label>
            <Input
              id="convert-goal-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={2}
              maxLength={80}
              required
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="convert-goal-description">Descrição (opcional)</Label>
            <Input
              id="convert-goal-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={255}
              placeholder="Descreva o objetivo compartilhado"
              disabled={submitting}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="convert-goal-amount">
                Valor-alvo do grupo (R$)
                {goal.status === "COMPLETED" ? " *" : " (opcional)"}
              </Label>
              <Input
                id="convert-goal-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={targetAmount}
                onChange={(event) => setTargetAmount(event.target.value)}
                required={goal.status === "COMPLETED"}
                placeholder={
                  goal.status === "COMPLETED"
                    ? `Maior que ${formatCurrencyBRL(goal.currentAmount)}`
                    : "Ex.: 2000.00"
                }
                disabled={submitting}
              />
              {goal.status === "COMPLETED" && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Meta concluída exige um novo objetivo maior que{" "}
                  {formatCurrencyBRL(goal.currentAmount)}.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="convert-goal-date">Data-alvo (opcional)</Label>
              <Input
                id="convert-goal-date"
                type="date"
                value={targetDate}
                onChange={(event) => setTargetDate(event.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Ícone do grupo</Label>
            <IconPicker
              options={GROUP_ICON_OPTIONS}
              value={icon}
              onChange={setIcon}
              label="Selecionar ícone do grupo"
              disabled={submitting}
            />
          </div>

          <div className="space-y-2">
            <Label>Convidar amigos (opcional)</Label>
            {loadingFriends ? (
              <div className="flex items-center gap-2 rounded-md border p-3 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Carregando lista de amigos...
              </div>
            ) : friends.length === 0 ? (
              <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                Você ainda não possui amigos aceitos para convidar agora. Você poderá convidar
                depois na tela do grupo.
              </p>
            ) : (
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-md border p-2">
                {friends.map((friendship) => {
                  const isChecked = selectedFriendIds.includes(friendship.friend.id);
                  return (
                    <label
                      key={friendship.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted/60"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleFriend(friendship.friend.id)}
                          disabled={submitting}
                          className="size-4 accent-[#015363]"
                        />
                        <span className="font-medium">{friendship.friend.name}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        @{friendship.friend.username}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {formError}
            </p>
          )}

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
            <Button type="submit" className="cursor-pointer" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  Convertendo...
                </>
              ) : (
                "Criar grupo"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
