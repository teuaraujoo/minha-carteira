"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck, ShieldOff, UserCheck } from "lucide-react";
import {
  AdminErrorState,
  AdminStatusBadge,
  formatAdminDateTime,
  getAdminErrorMessage,
  getAdminUserStatusBadge,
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
import { useAdminUserDetailQuery } from "@/hooks/use-admin-queries";
import { cn } from "@/lib/utils";
import type { AdminUserDetailDto } from "@/services/admin.service";

interface AdminUserDetailDialogProps {
  userId: string | null;
  currentUserId?: string;
  open: boolean;
  isActionPending: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleTelegramCapability: (user: AdminUserDetailDto) => Promise<void>;
  onRequestDeactivate: (user: AdminUserDetailDto) => void;
  onRequestReactivate: (user: AdminUserDetailDto) => void;
  onRequestRevokeSessions: (user: AdminUserDetailDto) => void;
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminUserDetailDialog({
  userId,
  currentUserId,
  open,
  isActionPending,
  onOpenChange,
  onToggleTelegramCapability,
  onRequestDeactivate,
  onRequestReactivate,
  onRequestRevokeSessions,
}: AdminUserDetailDialogProps) {
  const { data: user, isLoading, error, refetch } = useAdminUserDetailQuery(
    userId,
    open,
  );
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const isSelf = Boolean(user && currentUserId && user.id === currentUserId);
  const hasTelegram = Boolean(
    user?.capabilities.includes("TELEGRAM_TRANSACTIONS"),
  );
  const statusBadge = user
    ? getAdminUserStatusBadge(user.status, user.deactivatedByType)
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle>Detalhes do Usuário</DialogTitle>
          <DialogDescription>
            Metadados de conta, sessões ativas e permissões operacionais (sem acesso a valores financeiros).
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-2">
          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar os detalhes deste usuário.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading || !user ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-16 animate-pulse rounded-xl bg-muted" />
              <div className="h-28 animate-pulse rounded-xl bg-muted" />
              <div className="h-20 animate-pulse rounded-xl bg-muted" />
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3.5 rounded-xl border border-border bg-muted/30 p-4">
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground">
                  {user.profileImage?.url && user.profileImage.url !== failedAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.profileImage.url}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedAvatarUrl(user.profileImage?.url ?? null)
                      }
                      className="size-full object-cover"
                    />
                  ) : (
                    <span>{getUserInitials(user.name)}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-base font-semibold text-foreground">
                      {user.name}
                    </p>
                    <AdminStatusBadge
                      variant={user.role === "ADMIN" ? "default" : "outline"}
                    >
                      {user.role === "ADMIN" ? "Admin" : "Usuário"}
                    </AdminStatusBadge>
                    {statusBadge ? (
                      <AdminStatusBadge variant={statusBadge.variant}>
                        {statusBadge.label}
                      </AdminStatusBadge>
                    ) : null}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">
                    @{user.username} • {user.email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Telefone: {user.phone || "Não informado"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">Sessões ativas</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {user.activeSessionsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">Contas</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {user.counts.accounts}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">Transações</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {user.counts.transactions}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">Recorrências</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {user.counts.recurringTransactions}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-border p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">Cadastro em</span>
                  <span className="font-medium text-foreground">
                    {formatAdminDateTime(user.createdAt)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">Onboarding concluído</span>
                  <span className="font-medium text-foreground">
                    {user.onboardingCompletedAt
                      ? formatAdminDateTime(user.onboardingCompletedAt)
                      : "Pendente"}
                  </span>
                </div>
                {user.status === "INACTIVE" ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                      <span className="text-muted-foreground">Desativado em</span>
                      <span className="font-medium text-foreground">
                        {formatAdminDateTime(user.inactivatedAt)}
                      </span>
                    </div>
                    {user.deactivatedBy ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-muted-foreground">Suspenso por</span>
                        <span className="font-medium text-foreground">
                          {user.deactivatedBy.name} ({user.deactivatedBy.email})
                        </span>
                      </div>
                    ) : null}
                    {user.deactivationReason ? (
                      <div className="space-y-1 border-t border-border pt-2">
                        <span className="text-muted-foreground">Motivo registrado</span>
                        <p className="rounded-lg bg-muted/50 p-2.5 text-foreground">
                          {user.deactivationReason}
                        </p>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <ShieldCheck
                      className="size-4 text-[#015363] dark:text-[#00C7C4]"
                      aria-hidden="true"
                    />
                    Lançamentos via Telegram
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Concede a permissão <code className="font-mono">TELEGRAM_TRANSACTIONS</code> ao usuário.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasTelegram}
                  aria-label="Alternar permissão TELEGRAM_TRANSACTIONS"
                  disabled={isActionPending}
                  onClick={() => void onToggleTelegramCapability(user)}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                    hasTelegram ? "bg-[#015363] dark:bg-[#00C7C4]" : "bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none block size-5 rounded-full bg-white shadow-xs transition-transform",
                      hasTelegram ? "translate-x-5" : "translate-x-0",
                    )}
                  />
                </button>
              </div>
            </>
          )}
        </div>

        <DialogFooter className="sticky bottom-0 flex-col gap-2 border-t border-border bg-card px-6 py-4 sm:flex-row sm:justify-between">
          {user ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isActionPending}
                onClick={() => onRequestRevokeSessions(user)}
                className="cursor-pointer"
              >
                <KeyRound className="size-4" aria-hidden="true" />
                Revogar sessões
              </Button>
              {user.status === "ACTIVE" ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isActionPending || isSelf}
                  title={
                    isSelf
                      ? "Você não pode suspender sua própria conta."
                      : undefined
                  }
                  onClick={() => onRequestDeactivate(user)}
                  className="cursor-pointer"
                >
                  <ShieldOff className="size-4" aria-hidden="true" />
                  {isSelf ? "Conta própria" : "Suspender"}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  disabled={isActionPending}
                  onClick={() => onRequestReactivate(user)}
                  className="cursor-pointer"
                >
                  <UserCheck className="size-4" aria-hidden="true" />
                  Reativar conta
                </Button>
              )}
            </div>
          ) : (
            <span />
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
