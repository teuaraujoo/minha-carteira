"use client";

import { useState } from "react";
import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { AdminUserListItemDto } from "@/services/admin.service";

interface AdminDeactivateUserDialogProps {
  user: Pick<AdminUserListItemDto, "id" | "name" | "email"> | null;
  open: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string | null) => Promise<void>;
}

export function AdminDeactivateUserDialog({
  user,
  open,
  isPending,
  onOpenChange,
  onConfirm,
}: AdminDeactivateUserDialogProps) {
  const [reason, setReason] = useState("");

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setReason("");
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit() {
    const trimmed = reason.trim();
    await onConfirm(trimmed.length > 0 ? trimmed : null);
    setReason("");
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <ShieldOff className="size-4" aria-hidden="true" />
            Suspender usuário
          </DialogTitle>
          <DialogDescription>
            {user ? (
              <>
                A conta de <strong className="text-foreground">{user.name}</strong> (
                {user.email}) será marcada como suspensa pela administração e todas
                as sessões ativas serão encerradas.
              </>
            ) : (
              "Confirme a suspensão desta conta."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-6 py-2">
          <Label htmlFor="admin-deactivate-reason">
            Motivo da suspensão (opcional)
          </Label>
          <textarea
            id="admin-deactivate-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={300}
            rows={3}
            disabled={isPending}
            placeholder="Descreva o motivo operacional ou de segurança..."
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
          />
          <p className="text-right text-xs text-muted-foreground">
            {reason.length}/300 caracteres
          </p>
        </div>

        <DialogFooter className="sticky bottom-0 border-t border-border bg-card px-6 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => handleOpenChange(false)}
            className="cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={isPending}
            loadingText="Suspendendo..."
            onClick={() => void handleSubmit()}
            className="cursor-pointer"
          >
            Confirmar suspensão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
