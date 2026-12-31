"use client";

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Lock,
  MailPlus,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  AdminConfirmDialog,
  AdminErrorState,
  AdminPageHeader,
  AdminPaginationBar,
  AdminStatusBadge,
  INVITE_STATUS_META,
  formatAdminDateTime,
  getAdminErrorMessage,
  useDebouncedValue,
} from "@/components/admin/admin-shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  invalidateAdminInvitesAndOverview,
  useAdminInvitesQuery,
  useAdminSettingsQuery,
} from "@/hooks/use-admin-queries";
import { cn } from "@/lib/utils";
import {
  adminService,
  type AdminInviteItemDto,
  type AdminInviteStatusFilter,
} from "@/services/admin.service";

const INVITE_STATUS_FILTER_ITEMS = {
  ALL: "Todos os status",
  PENDING: "Pendentes",
  USED: "Utilizados",
  REVOKED: "Revogados",
  EXPIRED: "Expirados",
} as const;

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AdminInvitesView() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | AdminInviteStatusFilter
  >("ALL");

  const [inviteEmail, setInviteEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [isUpdatingSetting, setIsUpdatingSetting] = useState(false);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminInviteItemDto | null>(
    null,
  );
  const [isRevoking, setIsRevoking] = useState(false);

  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const settingsQuery = useAdminSettingsQuery();
  const invitesQuery = useAdminInvitesQuery({
    page,
    pageSize: 15,
    ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
  });

  const inviteOnlyEnabled = settingsQuery.data?.inviteOnlyEnabled ?? false;
  const invites = invitesQuery.data?.items ?? [];

  async function handleToggleInviteOnly() {
    setIsUpdatingSetting(true);
    try {
      const updated = await adminService.updateInviteOnly(!inviteOnlyEnabled);
      await invalidateAdminInvitesAndOverview(queryClient);
      toast.success(
        updated.inviteOnlyEnabled
          ? "Modo somente para convidados ativado."
          : "Cadastro aberto reativado na plataforma.",
      );
    } catch (err) {
      toast.error(
        getAdminErrorMessage(
          err,
          "Não foi possível atualizar a configuração de acesso.",
        ),
      );
    } finally {
      setIsUpdatingSetting(false);
    }
  }

  async function handleCreateInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = inviteEmail.trim().toLowerCase();

    if (!SIMPLE_EMAIL_PATTERN.test(normalizedEmail)) {
      setEmailError("Informe um endereço de e-mail válido.");
      return;
    }

    setEmailError(null);
    setIsSendingInvite(true);
    try {
      await adminService.createInvite(normalizedEmail);
      await invalidateAdminInvitesAndOverview(queryClient);
      setInviteEmail("");
      setPage(1);
      toast.success(`Convite emitido para ${normalizedEmail}.`);
    } catch (err) {
      const message = getAdminErrorMessage(
        err,
        "Não foi possível emitir o convite.",
      );
      setEmailError(message);
      toast.error(message);
    } finally {
      setIsSendingInvite(false);
    }
  }

  async function handleResendInvite(invite: AdminInviteItemDto) {
    setResendingInviteId(invite.id);
    try {
      await adminService.resendInvite(invite.id);
      await invalidateAdminInvitesAndOverview(queryClient);
      toast.success(`Convite reenviado para ${invite.email}.`);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível reenviar o convite."),
      );
    } finally {
      setResendingInviteId(null);
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    setIsRevoking(true);
    try {
      await adminService.revokeInvite(revokeTarget.id);
      await invalidateAdminInvitesAndOverview(queryClient);
      toast.success(`Convite de ${revokeTarget.email} revogado.`);
      setRevokeTarget(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível revogar o convite."),
      );
    } finally {
      setIsRevoking(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Lançamento & Convites"
        description="Gerencie a restrição de cadastro por convite e acompanhe o ciclo de vida dos convites emitidos."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2">
                  <Lock
                    className="size-4 text-[#015363] dark:text-[#00C7C4]"
                    aria-hidden="true"
                  />
                  Modo Somente Convidados
                </CardTitle>
                <CardDescription>
                  Quando ativo, novos cadastros exigem um convite válido e pendente para o e-mail informado.
                </CardDescription>
              </div>
              {settingsQuery.isLoading ? (
                <div className="h-6 w-11 animate-pulse rounded-full bg-muted" />
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={inviteOnlyEnabled}
                  aria-label="Alternar modo somente para convidados"
                  disabled={isUpdatingSetting || settingsQuery.isError}
                  onClick={() => void handleToggleInviteOnly()}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                    inviteOnlyEnabled
                      ? "bg-[#015363] dark:bg-[#00C7C4]"
                      : "bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none block size-5 rounded-full bg-white shadow-xs transition-transform",
                      inviteOnlyEnabled ? "translate-x-5" : "translate-x-0",
                    )}
                  />
                </button>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <AdminStatusBadge variant={inviteOnlyEnabled ? "warning" : "success"}>
              {inviteOnlyEnabled ? "Acesso restrito" : "Cadastro aberto"}
            </AdminStatusBadge>
            <span>
              Atualizado em:{" "}
              {formatAdminDateTime(settingsQuery.data?.updatedAt ?? null)}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MailPlus
                className="size-4 text-[#015363] dark:text-[#00C7C4]"
                aria-hidden="true"
              />
              Emitir Novo Convite
            </CardTitle>
            <CardDescription>
              Convites substituem automaticamente qualquer convite pendente anterior para o mesmo e-mail.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateInvite} className="space-y-2" noValidate>
              <Label htmlFor="admin-invite-email">E-mail do convidado</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="admin-invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => {
                    setInviteEmail(event.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  aria-invalid={Boolean(emailError)}
                  disabled={isSendingInvite}
                  placeholder="pessoa@exemplo.com"
                  className="flex-1"
                />
                <Button
                  type="submit"
                  loading={isSendingInvite}
                  loadingText="Enviando..."
                  className="cursor-pointer shrink-0"
                >
                  <Send className="size-4" aria-hidden="true" />
                  Emitir convite
                </Button>
              </div>
              {emailError ? (
                <p className="text-xs text-destructive" role="alert">
                  {emailError}
                </p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por e-mail..."
                aria-label="Buscar convites por e-mail"
                className="pl-9"
              />
            </div>

            <Select
              items={INVITE_STATUS_FILTER_ITEMS}
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(
                  (value as "ALL" | AdminInviteStatusFilter) ?? "ALL",
                );
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar convites por status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(INVITE_STATUS_FILTER_ITEMS).map(
                  ([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>

          {invitesQuery.error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                invitesQuery.error,
                "Não foi possível carregar os convites.",
              )}
              onRetry={() => void invitesQuery.refetch()}
            />
          ) : invitesQuery.isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : invites.length === 0 ? (
            <Empty className="border-border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MailPlus className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhum convite encontrado</EmptyTitle>
                <EmptyDescription>
                  Emita um convite acima ou ajuste os filtros da listagem.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {invites.map((invite) => {
                  const statusMeta = INVITE_STATUS_META[invite.effectiveStatus];
                  const canResend =
                    invite.effectiveStatus === "PENDING" ||
                    invite.effectiveStatus === "EXPIRED";
                  const canRevoke = invite.effectiveStatus === "PENDING";
                  const isResendingThis = resendingInviteId === invite.id;

                  return (
                    <div
                      key={invite.id}
                      className="space-y-3 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {invite.email}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Por:{" "}
                            {invite.invitedBy
                              ? invite.invitedBy.name
                              : "Sistema"}
                          </p>
                        </div>
                        <AdminStatusBadge variant={statusMeta.variant}>
                          {statusMeta.label}
                        </AdminStatusBadge>
                      </div>

                      <div className="space-y-1 text-xs text-muted-foreground">
                        <p>Emitido em: {formatAdminDateTime(invite.createdAt)}</p>
                        <p>Expira em: {formatAdminDateTime(invite.expiresAt)}</p>
                        {invite.usedBy ? (
                          <p>
                            Utilizado por: {invite.usedBy.name} (
                            {formatAdminDateTime(invite.usedAt)})
                          </p>
                        ) : null}
                      </div>

                      {canResend || canRevoke ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                          {canResend ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isResendingThis || isRevoking}
                              onClick={() => void handleResendInvite(invite)}
                              className="cursor-pointer"
                            >
                              <RefreshCw
                                className={
                                  isResendingThis
                                    ? "size-3.5 animate-spin"
                                    : "size-3.5"
                                }
                                aria-hidden="true"
                              />
                              {isResendingThis ? "Reenviando..." : "Reenviar"}
                            </Button>
                          ) : null}
                          {canRevoke ? (
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              disabled={isResendingThis || isRevoking}
                              onClick={() => setRevokeTarget(invite)}
                              className="cursor-pointer"
                            >
                              <Ban className="size-3.5" aria-hidden="true" />
                              Revogar
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-3 pr-4">E-mail</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Emitido por</th>
                      <th className="px-4 py-3">Expira em</th>
                      <th className="px-4 py-3">Utilizado por</th>
                      <th className="py-3 pl-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {invites.map((invite) => {
                      const statusMeta =
                        INVITE_STATUS_META[invite.effectiveStatus];
                      const canResend =
                        invite.effectiveStatus === "PENDING" ||
                        invite.effectiveStatus === "EXPIRED";
                      const canRevoke = invite.effectiveStatus === "PENDING";
                      const isResendingThis = resendingInviteId === invite.id;

                      return (
                        <tr key={invite.id} className="hover:bg-muted/30">
                          <td className="py-3.5 pr-4 font-medium text-foreground">
                            {invite.email}
                          </td>
                          <td className="px-4 py-3.5">
                            <AdminStatusBadge variant={statusMeta.variant}>
                              {statusMeta.label}
                            </AdminStatusBadge>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground">
                            {invite.invitedBy ? invite.invitedBy.name : "Sistema"}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                            {formatAdminDateTime(invite.expiresAt)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground">
                            {invite.usedBy
                              ? `${invite.usedBy.name} (${formatAdminDateTime(invite.usedAt)})`
                              : "—"}
                          </td>
                          <td className="py-3.5 pl-4">
                            <div className="flex items-center justify-end gap-1.5">
                              {canResend ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isResendingThis || isRevoking}
                                  onClick={() => void handleResendInvite(invite)}
                                  className="cursor-pointer"
                                >
                                  <RefreshCw
                                    className={
                                      isResendingThis
                                        ? "size-3.5 animate-spin"
                                        : "size-3.5"
                                    }
                                    aria-hidden="true"
                                  />
                                  {isResendingThis ? "Reenviando..." : "Reenviar"}
                                </Button>
                              ) : null}
                              {canRevoke ? (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={isResendingThis || isRevoking}
                                  onClick={() => setRevokeTarget(invite)}
                                  className="cursor-pointer"
                                >
                                  Revogar
                                </Button>
                              ) : null}
                              {!canResend && !canRevoke ? (
                                <span className="text-xs text-muted-foreground">
                                  —
                                </span>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <AdminPaginationBar
                pagination={invitesQuery.data?.pagination}
                onPageChange={setPage}
                isFetching={invitesQuery.isFetching}
              />
            </>
          )}
        </CardContent>
      </Card>

      <AdminConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revogar convite"
        description={
          revokeTarget
            ? `O convite enviado para ${revokeTarget.email} deixará de aceitar novos cadastros.`
            : "Confirme a revogação deste convite."
        }
        confirmLabel="Confirmar revogação"
        confirmVariant="destructive"
        isPending={isRevoking}
        onConfirm={handleConfirmRevoke}
      />
    </div>
  );
}
