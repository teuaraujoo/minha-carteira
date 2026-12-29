"use client";

import { createElement, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FolderKanban, Pencil, Plus, Power } from "lucide-react";
import toast from "react-hot-toast";
import { DEFAULT_ACCOUNT_COLOR } from "@/components/accounts/account-catalog";
import { AdminDefaultCategoryDialog } from "@/components/admin/admin-default-category-dialog";
import {
  AdminConfirmDialog,
  AdminErrorState,
  AdminPageHeader,
  AdminStatusBadge,
  formatAdminDate,
  getAdminErrorMessage,
} from "@/components/admin/admin-shared";
import { resolveCategoryIconByKey } from "@/components/categories/category-catalog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  invalidateAdminDefaultCategoriesAndOverview,
  useAdminDefaultCategoriesQuery,
} from "@/hooks/use-admin-queries";
import {
  adminService,
  type AdminCategoryStatus,
  type AdminDefaultCategoryDto,
} from "@/services/admin.service";

const STATUS_FILTER_ITEMS = {
  ALL: "Todas",
  ACTIVE: "Ativas",
  INACTIVE: "Inativas",
} as const;

export function AdminDefaultCategoriesView() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<"ALL" | AdminCategoryStatus>(
    "ALL",
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<AdminDefaultCategoryDto | null>(null);
  const [statusTarget, setStatusTarget] =
    useState<AdminDefaultCategoryDto | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const { data: categories = [], isLoading, error, refetch } =
    useAdminDefaultCategoriesQuery(
      statusFilter !== "ALL" ? { status: statusFilter } : {},
    );

  function handleOpenCreate() {
    setEditingCategory(null);
    setDialogOpen(true);
  }

  function handleOpenEdit(category: AdminDefaultCategoryDto) {
    setEditingCategory(category);
    setDialogOpen(true);
  }

  async function handleSaveCategory(values: {
    name: string;
    color: string;
    icon: string;
  }) {
    setIsMutating(true);
    try {
      if (editingCategory) {
        await adminService.updateDefaultCategory(editingCategory.id, values);
        toast.success(`Categoria "${values.name}" atualizada.`);
      } else {
        await adminService.createDefaultCategory(values);
        toast.success(`Categoria padrão "${values.name}" criada.`);
      }
      await invalidateAdminDefaultCategoriesAndOverview(queryClient);
      setDialogOpen(false);
      setEditingCategory(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível salvar a categoria padrão."),
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleConfirmToggleStatus() {
    if (!statusTarget) return;
    const nextStatus: AdminCategoryStatus =
      statusTarget.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setIsMutating(true);
    try {
      await adminService.updateDefaultCategoryStatus(statusTarget.id, nextStatus);
      await invalidateAdminDefaultCategoriesAndOverview(queryClient);
      toast.success(
        nextStatus === "ACTIVE"
          ? `Categoria "${statusTarget.name}" reativada.`
          : `Categoria "${statusTarget.name}" inativada.`,
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(
          err,
          "Não foi possível alterar o status da categoria.",
        ),
      );
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Categorias Padrão Globais"
        description="Crie, edite e ative ou inative categorias padrão disponíveis para todos os usuários."
        actions={
          <Button
            type="button"
            onClick={handleOpenCreate}
            className="cursor-pointer"
          >
            <Plus className="size-4" aria-hidden="true" />
            Nova categoria padrão
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:max-w-xs">
              <Select
                items={STATUS_FILTER_ITEMS}
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(
                    (value as "ALL" | AdminCategoryStatus) ?? "ALL",
                  );
                }}
              >
                <SelectTrigger aria-label="Filtrar categorias padrão por status">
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
            </div>
            <p className="text-xs text-muted-foreground">
              {categories.length}{" "}
              {categories.length === 1
                ? "categoria listada"
                : "categorias listadas"}
            </p>
          </div>

          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar as categorias padrão.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : categories.length === 0 ? (
            <Empty className="border-border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderKanban className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhuma categoria padrão encontrada</EmptyTitle>
                <EmptyDescription>
                  Crie uma categoria padrão global ou altere o filtro de status.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {categories.map((category) => {
                  const Icon = resolveCategoryIconByKey(category.icon);
                  const badgeColor = category.color || DEFAULT_ACCOUNT_COLOR;
                  return (
                    <div
                      key={category.id}
                      className="space-y-3 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white"
                            style={{ backgroundColor: badgeColor }}
                          >
                            {createElement(Icon, {
                              className: "size-4",
                              "aria-hidden": true,
                            })}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {category.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {category.transactionsCount} uso(s) •{" "}
                              {formatAdminDate(category.updatedAt)}
                            </p>
                          </div>
                        </div>
                        <AdminStatusBadge
                          variant={
                            category.status === "ACTIVE" ? "success" : "muted"
                          }
                        >
                          {category.status === "ACTIVE" ? "Ativa" : "Inativa"}
                        </AdminStatusBadge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEdit(category)}
                          className="cursor-pointer"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant={
                            category.status === "ACTIVE"
                              ? "destructive"
                              : "default"
                          }
                          size="sm"
                          disabled={isMutating}
                          onClick={() => setStatusTarget(category)}
                          className="cursor-pointer"
                        >
                          <Power className="size-3.5" aria-hidden="true" />
                          {category.status === "ACTIVE" ? "Inativar" : "Ativar"}
                        </Button>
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
                      <th className="py-3 pr-4">Categoria</th>
                      <th className="px-4 py-3">Cor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Transações</th>
                      <th className="px-4 py-3">Atualizada em</th>
                      <th className="py-3 pl-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {categories.map((category) => {
                      const Icon = resolveCategoryIconByKey(category.icon);
                      const badgeColor =
                        category.color || DEFAULT_ACCOUNT_COLOR;
                      return (
                        <tr key={category.id} className="hover:bg-muted/30">
                          <td className="py-3.5 pr-4">
                            <div className="flex items-center gap-3">
                              <span
                                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
                                style={{ backgroundColor: badgeColor }}
                              >
                                {createElement(Icon, {
                                  className: "size-4",
                                  "aria-hidden": true,
                                })}
                              </span>
                              <span className="font-medium text-foreground">
                                {category.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">
                            {badgeColor}
                          </td>
                          <td className="px-4 py-3.5">
                            <AdminStatusBadge
                              variant={
                                category.status === "ACTIVE"
                                  ? "success"
                                  : "muted"
                              }
                            >
                              {category.status === "ACTIVE"
                                ? "Ativa"
                                : "Inativa"}
                            </AdminStatusBadge>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                            {category.transactionsCount}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                            {formatAdminDate(category.updatedAt)}
                          </td>
                          <td className="py-3.5 pl-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEdit(category)}
                                className="cursor-pointer"
                              >
                                <Pencil
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant={
                                  category.status === "ACTIVE"
                                    ? "destructive"
                                    : "default"
                                }
                                size="sm"
                                disabled={isMutating}
                                onClick={() => setStatusTarget(category)}
                                className="cursor-pointer"
                              >
                                {category.status === "ACTIVE"
                                  ? "Inativar"
                                  : "Ativar"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <AdminDefaultCategoryDialog
        open={dialogOpen}
        category={editingCategory}
        isPending={isMutating}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingCategory(null);
        }}
        onSubmit={handleSaveCategory}
      />

      <AdminConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget?.status === "ACTIVE"
            ? "Inativar categoria padrão"
            : "Ativar categoria padrão"
        }
        description={
          statusTarget
            ? statusTarget.status === "ACTIVE"
              ? `A categoria "${statusTarget.name}" deixará de ser sugerida em novos cadastros.`
              : `A categoria "${statusTarget.name}" voltará a ficar disponível globalmente.`
            : "Confirme a alteração de status."
        }
        confirmLabel={
          statusTarget?.status === "ACTIVE" ? "Inativar" : "Ativar"
        }
        confirmVariant={
          statusTarget?.status === "ACTIVE" ? "destructive" : "default"
        }
        isPending={isMutating}
        onConfirm={handleConfirmToggleStatus}
      />
    </div>
  );
}
