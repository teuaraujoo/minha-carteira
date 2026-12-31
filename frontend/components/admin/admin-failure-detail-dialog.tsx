"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import {
  AdminErrorState,
  AdminStatusBadge,
  FAILURE_SEVERITY_META,
  FAILURE_SOURCE_LABELS,
  formatAdminDateTime,
  getAdminErrorMessage,
} from "@/components/admin/admin-shared";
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
import { useAdminFailureDetailQuery } from "@/hooks/use-admin-queries";
import type { AdminFailureItemDto } from "@/services/admin.service";

interface AdminFailureDetailDialogProps {
  failureId: string | null;
  open: boolean;
  isMutating: boolean;
  onOpenChange: (open: boolean) => void;
  onResolve: (failure: AdminFailureItemDto, note: string | null) => Promise<void>;
  onReopen: (failure: AdminFailureItemDto) => Promise<void>;
}

export function AdminFailureDetailDialog({
  failureId,
  open,
  isMutating,
  onOpenChange,
  onResolve,
  onReopen,
}: AdminFailureDetailDialogProps) {
  const [note, setNote] = useState("");
  const { data: failure, isLoading, error, refetch } = useAdminFailureDetailQuery(
    failureId,
    open,
  );

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setNote("");
    }
    onOpenChange(nextOpen);
  }

  async function handleResolveClick() {
    if (!failure) return;
    const trimmed = note.trim();
    await onResolve(failure, trimmed.length > 0 ? trimmed : null);
    setNote("");
  }

  const severityMeta = failure
    ? FAILURE_SEVERITY_META[failure.severity]
    : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle>Detalhes da Falha Operacional</DialogTitle>
          <DialogDescription>
            Diagnóstico técnico, contexto da ocorrência e registro de resolução administrativa.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-2">
          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar os detalhes desta falha.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading || !failure ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-16 animate-pulse rounded-xl bg-muted" />
              <div className="h-28 animate-pulse rounded-xl bg-muted" />
              <div className="h-28 animate-pulse rounded-xl bg-muted" />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminStatusBadge variant="outline">
                      {FAILURE_SOURCE_LABELS[failure.source]}
                    </AdminStatusBadge>
                    {severityMeta ? (
                      <AdminStatusBadge variant={severityMeta.variant}>
                        {severityMeta.label}
                      </AdminStatusBadge>
                    ) : null}
                    <AdminStatusBadge
                      variant={failure.resolvedAt ? "success" : "warning"}
                    >
                      {failure.resolvedAt ? "Resolvida" : "Aberta"}
                    </AdminStatusBadge>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground">
                    Operação: {failure.operation}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatAdminDateTime(failure.createdAt)}
                </span>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Mensagem de erro
                </p>
                <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-3.5 text-sm text-foreground">
                  {failure.errorMessage}
                </div>
              </div>

              <div className="grid gap-3 rounded-xl border border-border p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Código do erro</span>
                  <p className="mt-0.5 font-mono font-medium text-foreground">
                    {failure.errorCode || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Usuário relacionado</span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {failure.user
                      ? `${failure.user.name} (${failure.user.email})`
                      : failure.userId || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Entidade</span>
                  <p className="mt-0.5 font-mono font-medium text-foreground">
                    {failure.entityType
                      ? `${failure.entityType}${failure.entityId ? ` (${failure.entityId})` : ""}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">ID do incidente</span>
                  <p className="mt-0.5 truncate font-mono font-medium text-foreground">
                    {failure.id}
                  </p>
                </div>
              </div>

              {failure.metadata ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Metadados sanitizados
                  </p>
                  <pre className="max-h-48 overflow-x-auto rounded-xl border border-border bg-muted/40 p-3 font-mono text-xs text-foreground">
                    {JSON.stringify(failure.metadata, null, 2)}
                  </pre>
                </div>
              ) : null}

              {failure.resolvedAt ? (
                <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">Resolvida em</span>
                    <span className="font-medium text-foreground">
                      {formatAdminDateTime(failure.resolvedAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">Resolvida por</span>
                    <span className="font-medium text-foreground">
                      {failure.resolvedBy
                        ? `${failure.resolvedBy.name} (${failure.resolvedBy.email})`
                        : "Administração"}
                    </span>
                  </div>
                  {failure.resolutionNote ? (
                    <div className="space-y-1 border-t border-border pt-2">
                      <span className="text-muted-foreground">
                        Nota de resolução
                      </span>
                      <p className="text-foreground">{failure.resolutionNote}</p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="admin-failure-resolution-note">
                    Nota de resolução (opcional)
                  </Label>
                  <textarea
                    id="admin-failure-resolution-note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={300}
                    rows={3}
                    disabled={isMutating}
                    placeholder="Registre a ação corretiva aplicada ou observação para auditoria..."
                    className="w-full rounded-xl border border-input bg-background px-3.5 py-2 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                  />
                  <p className="text-right text-xs text-muted-foreground">
                    {note.length}/300 caracteres
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="sticky bottom-0 flex-col gap-2 border-t border-border bg-card px-6 py-4 sm:flex-row sm:justify-between">
          {failure ? (
            failure.resolvedAt ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={isMutating}
                loadingText="Reabrindo..."
                onClick={() => void onReopen(failure)}
                className="cursor-pointer"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reabrir falha
              </Button>
            ) : (
              <Button
                type="button"
                variant="default"
                size="sm"
                loading={isMutating}
                loadingText="Salvando..."
                onClick={() => void handleResolveClick()}
                className="cursor-pointer"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Marcar como resolvida
              </Button>
            )
          ) : (
            <span />
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            className="cursor-pointer"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
