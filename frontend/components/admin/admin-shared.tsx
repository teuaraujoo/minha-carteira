"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import type {
  AdminAuditAction,
  AdminDeactivationSource,
  AdminInviteStatusFilter,
  AdminOperationalFailureSeverity,
  AdminOperationalFailureSource,
  AdminPaginationMetaDto,
  AdminRecurringHealthItemDto,
  AdminUserStatus,
} from "@/services/admin.service";

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debouncedValue;
}

export function getAdminErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError && error.message.trim()) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

export function formatAdminDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function formatAdminDate(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

export const FAILURE_SOURCE_LABELS: Record<AdminOperationalFailureSource, string> = {
  EMAIL: "E-mail",
  NOTIFICATION: "Notificações",
  RECURRING_PROCESSING: "Recorrências",
  ACCOUNT_PURGE: "Expurgo de Contas",
};

export const FAILURE_SEVERITY_META: Record<
  AdminOperationalFailureSeverity,
  { label: string; variant: "warning" | "destructive" }
> = {
  WARNING: { label: "Alerta", variant: "warning" },
  ERROR: { label: "Erro", variant: "destructive" },
};

export const INVITE_STATUS_META: Record<
  AdminInviteStatusFilter,
  { label: string; variant: "warning" | "success" | "muted" | "destructive" }
> = {
  PENDING: { label: "Pendente", variant: "warning" },
  USED: { label: "Utilizado", variant: "success" },
  REVOKED: { label: "Revogado", variant: "muted" },
  EXPIRED: { label: "Expirado", variant: "destructive" },
};

export const RECURRING_FREQUENCY_LABELS: Record<
  AdminRecurringHealthItemDto["frequency"],
  string
> = {
  DAILY: "Diária",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
  YEARLY: "Anual",
};

export const AUDIT_ACTION_LABELS: Record<AdminAuditAction, string> = {
  USER_DEACTIVATED: "Usuário suspenso",
  USER_REACTIVATED: "Usuário reativado",
  USER_SESSIONS_REVOKED: "Sessões revogadas",
  USER_CAPABILITIES_UPDATED: "Permissões atualizadas",
  SYSTEM_SETTING_UPDATED: "Configuração do sistema alterada",
  INVITE_CREATED: "Convite emitido",
  INVITE_RESENT: "Convite reenviado",
  INVITE_REVOKED: "Convite revogado",
  FAILURE_RESOLVED: "Falha resolvida",
  FAILURE_REOPENED: "Falha reaberta",
  JOB_RECURRING_TRIGGERED: "Job de recorrências disparado",
  JOB_PURGE_TRIGGERED: "Job de expurgo disparado",
  DEFAULT_CATEGORY_CREATED: "Categoria padrão criada",
  DEFAULT_CATEGORY_UPDATED: "Categoria padrão editada",
  DEFAULT_CATEGORY_STATUS_CHANGED: "Status da categoria alterado",
};

export function getAdminUserStatusBadge(
  status: AdminUserStatus,
  deactivatedByType: AdminDeactivationSource | null,
): { label: string; variant: "success" | "warning" | "destructive" | "muted" } {
  if (status === "ACTIVE") {
    return { label: "Ativo", variant: "success" };
  }
  if (deactivatedByType === "ADMIN") {
    return { label: "Suspenso por Admin", variant: "destructive" };
  }
  if (deactivatedByType === "SELF") {
    return { label: "Inativo (própria conta)", variant: "warning" };
  }
  return { label: "Inativo", variant: "muted" };
}

interface AdminPageHeaderProps {
  title: string;
  description: string;
  badge?: ReactNode;
  actions?: ReactNode;
}

export function AdminPageHeader({
  title,
  description,
  badge,
  actions,
}: AdminPageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

interface AdminPaginationBarProps {
  pagination?: AdminPaginationMetaDto;
  onPageChange: (nextPage: number) => void;
  isFetching?: boolean;
}

export function AdminPaginationBar({
  pagination,
  onPageChange,
  isFetching = false,
}: AdminPaginationBarProps) {
  if (!pagination || pagination.totalPages <= 1) {
    if (!pagination || pagination.total === 0) return null;
    return (
      <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
        <span>
          {pagination.total}{" "}
          {pagination.total === 1 ? "registro encontrado" : "registros encontrados"}
        </span>
      </div>
    );
  }

  const { page, totalPages, total } = pagination;

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">
        Página <span className="font-medium text-foreground">{page}</span> de{" "}
        <span className="font-medium text-foreground">{totalPages}</span> •{" "}
        {total} {total === 1 ? "registro" : "registros"}
      </p>
      <div className="flex items-center gap-2 self-end sm:self-auto">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1 || isFetching}
          onClick={() => onPageChange(page - 1)}
          className="cursor-pointer"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Anterior
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages || isFetching}
          onClick={() => onPageChange(page + 1)}
          className="cursor-pointer"
        >
          Próxima
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

interface AdminConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "default" | "destructive";
  isPending?: boolean;
  onConfirm: () => void | Promise<void>;
  children?: ReactNode;
}

export function AdminConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  confirmVariant = "default",
  isPending = false,
  onConfirm,
  children,
}: AdminConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">{children}</div>
        ) : null}
        <DialogFooter className="sticky bottom-0 mt-2 border-t border-border bg-card px-6 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            loading={isPending}
            loadingText="Processando..."
            onClick={() => void onConfirm()}
            className="cursor-pointer"
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface AdminErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
}

export function AdminErrorState({
  title = "Não foi possível carregar os dados",
  description,
  onRetry,
}: AdminErrorStateProps) {
  return (
    <Card className="border-destructive/30">
      <CardContent className="flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="cursor-pointer shrink-0"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Tentar novamente
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

interface AdminBadgeToneProps {
  variant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "muted";
  children: ReactNode;
  className?: string;
}

export function AdminStatusBadge({
  variant = "outline",
  children,
  className,
}: AdminBadgeToneProps) {
  return (
    <Badge variant={variant} className={cn("whitespace-nowrap", className)}>
      {children}
    </Badge>
  );
}
