"use client";

import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Loader2 } from "lucide-react";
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
import { ApiClientError, clearCsrfTokenCache } from "@/services/api-client";
import { usersService } from "@/services/users.service";

interface DeactivateAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeactivateAccountDialog(props: DeactivateAccountDialogProps) {
  return <DeactivateAccountDialogInner key={String(props.open)} {...props} />;
}

function DeactivateAccountDialogInner({
  open,
  onOpenChange,
}: DeactivateAccountDialogProps) {
  const [confirmationText, setConfirmationText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isConfirmed = confirmationText.trim().toUpperCase() === "DESATIVAR";

  async function handleConfirm(event: FormEvent) {
    event.preventDefault();
    if (!isConfirmed || submitting) return;
    setErrorMessage(null);

    try {
      setSubmitting(true);
      await usersService.deactivateMe();
      clearCsrfTokenCache();
      toast.success("Sua conta foi desativada com sucesso.");
      window.location.replace("/login");
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível desativar sua conta. Tente novamente.";
      setErrorMessage(message);
      toast.error(message);
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
            Desativar conta
          </DialogTitle>
          <DialogDescription>
            Esta ação encerra todas as suas sessões e bloqueia imediatamente o
            acesso à plataforma.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-xs leading-relaxed text-foreground">
          <ul className="list-disc space-y-1 pl-4">
            <li>Todas as sessões autenticadas serão revogadas imediatamente.</li>
            <li>Não será possível acessar a plataforma enquanto estiver inativa.</li>
            <li>
              Seus dados financeiros serão preservados durante o período de
              inatividade e você poderá reativar a conta por e-mail.
            </li>
            <li className="font-medium text-destructive">
              Atenção: caso a conta permaneça desativada por mais de 30 dias, ela
              e todos os seus dados serão excluídos automaticamente de forma
              definitiva.
            </li>
          </ul>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="deactivate-confirm-input">
              Digite <strong>DESATIVAR</strong> para confirmar
            </Label>
            <Input
              id="deactivate-confirm-input"
              value={confirmationText}
              onChange={(event) => setConfirmationText(event.target.value)}
              placeholder="DESATIVAR"
              autoComplete="off"
              disabled={submitting}
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errorMessage}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!isConfirmed || submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  Desativando...
                </>
              ) : (
                "Confirmar desativação"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
