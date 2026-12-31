"use client";

import { useState, type FormEvent } from "react";
import { GROUP_ICON_OPTIONS } from "@/components/groups/group-catalog";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  formatNumberToCurrencyInput,
  parseCurrencyInput,
} from "@/lib/currency-input";
import type { CreateGroupPayload, GroupStatus, GroupSummaryDto, UpdateGroupPayload } from "@/services/groups.service";

const GROUP_STATUS_ITEMS: Record<GroupStatus, string> = {
  ACTIVE: "Ativo",
  COMPLETED: "Concluído",
  CANCELLED: "Encerrado",
};

interface GroupFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingGroup?: GroupSummaryDto | null;
  submitting: boolean;
  onSubmitCreate: (payload: CreateGroupPayload) => Promise<void>;
  onSubmitUpdate?: (payload: UpdateGroupPayload) => Promise<void>;
}

interface GroupFormFieldsProps {
  editingGroup?: GroupSummaryDto | null;
  submitting: boolean;
  onCancel: () => void;
  onSubmitCreate: (payload: CreateGroupPayload) => Promise<void>;
  onSubmitUpdate?: (payload: UpdateGroupPayload) => Promise<void>;
}

function GroupFormFields({
  editingGroup,
  submitting,
  onCancel,
  onSubmitCreate,
  onSubmitUpdate,
}: GroupFormFieldsProps) {
  const [name, setName] = useState(editingGroup?.name ?? "");
  const [description, setDescription] = useState(editingGroup?.description ?? "");
  const [icon, setIcon] = useState<string>(editingGroup?.icon ?? GROUP_ICON_OPTIONS[0].key);
  const [goal, setGoal] = useState(
    formatNumberToCurrencyInput(editingGroup?.goal, { emptyWhenZero: true }),
  );
  const [targetDate, setTargetDate] = useState(
    editingGroup?.targetDate ? editingGroup.targetDate.slice(0, 10) : "",
  );
  const [status, setStatus] = useState<GroupStatus>(editingGroup?.status ?? "ACTIVE");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedCandidate = goal.trim() ? parseCurrencyInput(goal) : null;
    const parsedGoal =
      parsedCandidate !== null && Number.isFinite(parsedCandidate) && parsedCandidate > 0
        ? Math.round(parsedCandidate * 100) / 100
        : null;
    const parsedDate = targetDate.trim() ? new Date(`${targetDate}T12:00:00.000Z`).toISOString() : null;

    if (editingGroup && onSubmitUpdate) {
      await onSubmitUpdate({
        name: name.trim(),
        description: description.trim() || null,
        icon,
        goal: parsedGoal,
        targetDate: parsedDate,
        status,
      });
      return;
    }

    await onSubmitCreate({
      name: name.trim(),
      description: description.trim() || null,
      icon,
      goal: parsedGoal,
      targetDate: parsedDate,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="group-name">Nome do grupo</Label>
        <Input
          id="group-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: Viagem de Férias"
          required
          minLength={2}
          maxLength={80}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="group-description">Descrição (opcional)</Label>
        <Input
          id="group-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Objetivo ou regras do grupo"
          maxLength={255}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="group-goal">Meta (opcional)</Label>
          <CurrencyInput
            id="group-goal"
            value={goal}
            onValueChange={setGoal}
            allowEmpty
            placeholder="0,00"
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="group-target-date">Data-alvo (opcional)</Label>
          <Input
            id="group-target-date"
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Ícone</Label>
        <IconPicker
          options={GROUP_ICON_OPTIONS}
          value={icon}
          onChange={setIcon}
          label="Selecionar ícone do grupo"
          disabled={submitting}
        />
      </div>

      {editingGroup && (
        <div className="space-y-1.5">
          <Label>Status do grupo</Label>
          <Select value={status} items={GROUP_STATUS_ITEMS} onValueChange={(value) => setStatus(value as GroupStatus)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ACTIVE">Ativo</SelectItem>
              <SelectItem value="COMPLETED">Concluído</SelectItem>
              <SelectItem value="CANCELLED">Encerrado</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <DialogFooter className="sticky -bottom-4 -mx-4 border-t border-border/70 bg-card px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:pt-2">
        <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="submit"
          loading={submitting}
          loadingText="Salvando..."
          disabled={name.trim().length < 2}
        >
          {editingGroup ? "Salvar alterações" : "Criar grupo"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function GroupFormDialog({
  open,
  onOpenChange,
  editingGroup,
  submitting,
  onSubmitCreate,
  onSubmitUpdate,
}: GroupFormDialogProps) {
  const formKey = `${editingGroup?.id ?? "new"}-${open ? "open" : "closed"}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editingGroup ? "Editar grupo" : "Novo grupo de economia"}</DialogTitle>
          <DialogDescription>
            {editingGroup
              ? "Atualize os dados e o objetivo do grupo."
              : "Crie uma meta individual ou compartilhada com seus amigos."}
          </DialogDescription>
        </DialogHeader>
        <GroupFormFields
          key={formKey}
          editingGroup={editingGroup}
          submitting={submitting}
          onCancel={() => onOpenChange(false)}
          onSubmitCreate={onSubmitCreate}
          onSubmitUpdate={onSubmitUpdate}
        />
      </DialogContent>
    </Dialog>
  );
}
