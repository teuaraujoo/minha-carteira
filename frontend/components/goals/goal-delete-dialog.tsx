"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GoalDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goalName: string;
  submitting: boolean;
  onConfirm: () => Promise<void>;
}

export function GoalDeleteDialog({
  open,
  onOpenChange,
  goalName,
  submitting,
  onConfirm,
}: GoalDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5 shrink-0" />
            Excluir meta
          </DialogTitle>
          <DialogDescription>
            Você tem certeza que deseja excluir a meta <strong>{goalName}</strong>?
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-muted-foreground">
          Ao excluir esta meta, <strong>todo o histórico de contribuições vinculado a ela será perdido permanentemente</strong>.
          Os lançamentos financeiros já debitados das suas contas permanecerão preservados no extrato.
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
            type="button"
            variant="destructive"
            className="cursor-pointer"
            onClick={() => void onConfirm()}
            loading={submitting}
            loadingText="Excluindo..."
          >
            Excluir meta e histórico
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
