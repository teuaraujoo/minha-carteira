"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  KeyRound,
  Search,
  ShieldOff,
  UserCheck,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminDeactivateUserDialog } from "@/components/admin/admin-deactivate-user-dialog";
import {
  AdminConfirmDialog,
  AdminErrorState,
  AdminPageHeader,
  AdminPaginationBar,
  AdminStatusBadge,
  formatAdminDate,
  getAdminErrorMessage,
  getAdminUserStatusBadge,
  useDebouncedValue,
} from "@/components/admin/admin-shared";
import { AdminUserDetailDialog } from "@/components/admin/admin-user-detail-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  invalidateAdminUsersAndOverview,
  useAdminUsersQuery,
} from "@/hooks/use-admin-queries";
import { useCurrentUserQuery } from "@/hooks/use-app-queries";
import {
  adminService,
  type AdminDeactivationSource,
  type AdminUserCapability,
  type AdminUserDetailDto,
  type AdminUserListItemDto,
  type AdminUserRole,
  type AdminUserStatus,
} from "@/services/admin.service";

const STATUS_FILTER_ITEMS = {
  ALL: "Todos os status",
  ACTIVE: "Ativos",
  INACTIVE: "Inativos / Suspensos",
} as const;

const ROLE_FILTER_ITEMS = {
  ALL: "Todos os perfis",
  USER: "Usuários",
  ADMIN: "Admins",
} as const;

const DEACTIVATION_FILTER_ITEMS = {
  ALL: "Qualquer origem",
  SELF: "Inativos por conta própria",
  ADMIN: "Suspensos por admin",
} as const;

const CAPABILITY_FILTER_ITEMS = {
  ALL: "Todas as permissões",
  TELEGRAM_TRANSACTIONS: "Telegram ativo",
} as const;

export function AdminUsersView() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUserQuery();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | AdminUserStatus>("ALL");
  const [roleFilter, setRoleFilter] = useState<"ALL" | AdminUserRole>("ALL");
  const [deactivatedByFilter, setDeactivatedByFilter] = useState<
    "ALL" | AdminDeactivationSource
  >("ALL");
  const [capabilityFilter, setCapabilityFilter] = useState<
    "ALL" | AdminUserCapability
  >("ALL");

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [deactivateTarget, setDeactivateTarget] =
    useState<AdminUserListItemDto | null>(null);
  const [reactivateTarget, setReactivateTarget] =
    useState<AdminUserListItemDto | null>(null);
  const [revokeSessionsTarget, setRevokeSessionsTarget] =
    useState<AdminUserListItemDto | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const { data, isLoading, isFetching, error, refetch } = useAdminUsersQuery({
    page,
    pageSize: 15,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
    ...(roleFilter !== "ALL" ? { role: roleFilter } : {}),
    ...(deactivatedByFilter !== "ALL"
      ? { deactivatedByType: deactivatedByFilter }
      : {}),
    ...(capabilityFilter !== "ALL" ? { capability: capabilityFilter } : {}),
  });

  const items = data?.items ?? [];

  async function handleDeactivate(reason: string | null) {
    if (!deactivateTarget) return;
    setIsMutating(true);
    try {
      await adminService.deactivateUser(deactivateTarget.id, reason);
      await invalidateAdminUsersAndOverview(queryClient, deactivateTarget.id);
      toast.success(`Conta de ${deactivateTarget.name} suspensa com sucesso.`);
      setDeactivateTarget(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível suspender este usuário."),
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleReactivate() {
    if (!reactivateTarget) return;
    setIsMutating(true);
    try {
      await adminService.reactivateUser(reactivateTarget.id);
      await invalidateAdminUsersAndOverview(queryClient, reactivateTarget.id);
      toast.success(`Conta de ${reactivateTarget.name} reativada.`);
      setReactivateTarget(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível reativar este usuário."),
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleRevokeSessions() {
    if (!revokeSessionsTarget) return;
    setIsMutating(true);
    try {
      const result = await adminService.revokeUserSessions(revokeSessionsTarget.id);
      await invalidateAdminUsersAndOverview(queryClient, revokeSessionsTarget.id);
      toast.success(
        `${result.revokedCount} sessão(ões) ativa(s) revogada(s) para ${revokeSessionsTarget.name}.`,
      );
      setRevokeSessionsTarget(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível revogar as sessões do usuário."),
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleToggleTelegramCapability(user: AdminUserDetailDto) {
    const hasTelegram = user.capabilities.includes("TELEGRAM_TRANSACTIONS");
    const nextCapabilities: AdminUserCapability[] = hasTelegram
      ? user.capabilities.filter((cap) => cap !== "TELEGRAM_TRANSACTIONS")
      : [...user.capabilities, "TELEGRAM_TRANSACTIONS"];

    setIsMutating(true);
    try {
      await adminService.updateUserCapabilities(user.id, nextCapabilities);
      await invalidateAdminUsersAndOverview(queryClient, user.id);
      toast.success(
        hasTelegram
          ? "Permissão de Telegram removida."
          : "Permissão de Telegram concedida.",
      );
    } catch (err) {
      toast.error(
        getAdminErrorMessage(
          err,
          "Não foi possível atualizar as permissões do usuário.",
        ),
      );
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Gestão de Usuários"
        description="Consulte contas cadastradas, gerencie permissões operacionais, sessões e suspensões."
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div className="relative md:col-span-2 lg:col-span-1">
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
                placeholder="Buscar nome, e-mail ou @user..."
                aria-label="Buscar usuários"
                className="pl-9"
              />
            </div>

            <Select
              items={STATUS_FILTER_ITEMS}
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter((value as "ALL" | AdminUserStatus) ?? "ALL");
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={ROLE_FILTER_ITEMS}
              value={roleFilter}
              onValueChange={(value) => {
                setRoleFilter((value as "ALL" | AdminUserRole) ?? "ALL");
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por perfil">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(ROLE_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={DEACTIVATION_FILTER_ITEMS}
              value={deactivatedByFilter}
              onValueChange={(value) => {
                setDeactivatedByFilter(
                  (value as "ALL" | AdminDeactivationSource) ?? "ALL",
                );
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por origem de inatividade">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DEACTIVATION_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={CAPABILITY_FILTER_ITEMS}
              value={capabilityFilter}
              onValueChange={(value) => {
                setCapabilityFilter(
                  (value as "ALL" | AdminUserCapability) ?? "ALL",
                );
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por permissão">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CAPABILITY_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar a lista de usuários.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Empty className="border-border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhum usuário encontrado</EmptyTitle>
                <EmptyDescription>
                  Ajuste os filtros ou o termo de busca para localizar contas.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {items.map((user) => {
                  const statusMeta = getAdminUserStatusBadge(
                    user.status,
                    user.deactivatedByType,
                  );
                  const isSelf = currentUser?.id === user.id;

                  return (
                    <div
                      key={user.id}
                      className="space-y-3 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {user.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            @{user.username} • {user.email}
                          </p>
                        </div>
                        <AdminStatusBadge variant={statusMeta.variant}>
                          {statusMeta.label}
                        </AdminStatusBadge>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <AdminStatusBadge
                          variant={user.role === "ADMIN" ? "default" : "outline"}
                        >
                          {user.role === "ADMIN" ? "Admin" : "Usuário"}
                        </AdminStatusBadge>
                        {user.capabilities.includes("TELEGRAM_TRANSACTIONS") ? (
                          <AdminStatusBadge variant="secondary">
                            Telegram
                          </AdminStatusBadge>
                        ) : null}
                        <span className="ml-auto text-muted-foreground">
                          Desde {formatAdminDate(user.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedUserId(user.id)}
                          className="cursor-pointer"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          Detalhes
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => setRevokeSessionsTarget(user)}
                          className="cursor-pointer"
                        >
                          <KeyRound className="size-3.5" aria-hidden="true" />
                          Sessões
                        </Button>
                        {user.status === "ACTIVE" ? (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={isMutating || isSelf}
                            onClick={() => setDeactivateTarget(user)}
                            className="cursor-pointer"
                          >
                            <ShieldOff className="size-3.5" aria-hidden="true" />
                            {isSelf ? "Você" : "Suspender"}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            disabled={isMutating}
                            onClick={() => setReactivateTarget(user)}
                            className="cursor-pointer"
                          >
                            <UserCheck className="size-3.5" aria-hidden="true" />
                            Reativar
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-3 pr-4">Usuário</th>
                      <th className="px-4 py-3">Perfil</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Permissões</th>
                      <th className="px-4 py-3">Cadastro</th>
                      <th className="py-3 pl-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((user) => {
                      const statusMeta = getAdminUserStatusBadge(
                        user.status,
                        user.deactivatedByType,
                      );
                      const isSelf = currentUser?.id === user.id;

                      return (
                        <tr key={user.id} className="hover:bg-muted/30">
                          <td className="py-3.5 pr-4">
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {user.name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                @{user.username} • {user.email}
                              </p>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <AdminStatusBadge
                              variant={user.role === "ADMIN" ? "default" : "outline"}
                            >
                              {user.role === "ADMIN" ? "Admin" : "Usuário"}
                            </AdminStatusBadge>
                          </td>
                          <td className="px-4 py-3.5">
                            <AdminStatusBadge variant={statusMeta.variant}>
                              {statusMeta.label}
                            </AdminStatusBadge>
                          </td>
                          <td className="px-4 py-3.5">
                            {user.capabilities.includes("TELEGRAM_TRANSACTIONS") ? (
                              <AdminStatusBadge variant="secondary">
                                Telegram
                              </AdminStatusBadge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Padrão
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                            {formatAdminDate(user.createdAt)}
                          </td>
                          <td className="py-3.5 pl-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedUserId(user.id)}
                                className="shrink-0 cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="size-4" aria-hidden="true" />
                                Inspecionar
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isMutating}
                                onClick={() => setRevokeSessionsTarget(user)}
                                className="shrink-0 cursor-pointer whitespace-nowrap"
                              >
                                Revogar sessões
                              </Button>
                              {user.status === "ACTIVE" ? (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={isMutating || isSelf}
                                  title={
                                    isSelf
                                      ? "Você não pode suspender sua própria conta."
                                      : undefined
                                  }
                                  onClick={() => setDeactivateTarget(user)}
                                  className="w-28 shrink-0 cursor-pointer justify-center whitespace-nowrap"
                                >
                                  {isSelf ? "Você" : "Suspender"}
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="default"
                                  size="sm"
                                  disabled={isMutating}
                                  onClick={() => setReactivateTarget(user)}
                                  className="w-28 shrink-0 cursor-pointer justify-center whitespace-nowrap"
                                >
                                  Reativar
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <AdminPaginationBar
                pagination={data?.pagination}
                onPageChange={setPage}
                isFetching={isFetching}
              />
            </>
          )}
        </CardContent>
      </Card>

      <AdminUserDetailDialog
        userId={selectedUserId}
        currentUserId={currentUser?.id}
        open={Boolean(selectedUserId)}
        isActionPending={isMutating}
        onOpenChange={(open) => {
          if (!open) setSelectedUserId(null);
        }}
        onToggleTelegramCapability={handleToggleTelegramCapability}
        onRequestDeactivate={(user) => setDeactivateTarget(user)}
        onRequestReactivate={(user) => setReactivateTarget(user)}
        onRequestRevokeSessions={(user) => setRevokeSessionsTarget(user)}
      />

      <AdminDeactivateUserDialog
        user={deactivateTarget}
        open={Boolean(deactivateTarget)}
        isPending={isMutating}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        onConfirm={handleDeactivate}
      />

      <AdminConfirmDialog
        open={Boolean(reactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setReactivateTarget(null);
        }}
        title="Reativar usuário"
        description={
          reactivateTarget
            ? `Deseja reativar a conta de ${reactivateTarget.name} (${reactivateTarget.email})? O usuário voltará a ter acesso imediato.`
            : "Confirme a reativação da conta."
        }
        confirmLabel="Confirmar reativação"
        isPending={isMutating}
        onConfirm={handleReactivate}
      />

      <AdminConfirmDialog
        open={Boolean(revokeSessionsTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeSessionsTarget(null);
        }}
        title="Revogar sessões ativas"
        description={
          revokeSessionsTarget
            ? `Todas as sessões autenticadas de ${revokeSessionsTarget.name} serão encerradas e o usuário precisará fazer login novamente.`
            : "Confirme a revogação das sessões."
        }
        confirmLabel="Revogar sessões"
        confirmVariant="destructive"
        isPending={isMutating}
        onConfirm={handleRevokeSessions}
      />
    </div>
  );
}
