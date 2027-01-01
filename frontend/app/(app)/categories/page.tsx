"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, RotateCcw, Search, X } from "lucide-react";
import toast from "react-hot-toast";

import { AccountMetricCard } from "@/components/accounts/account-metric-card";
import type { CategoryStatus } from "@/components/categories/category-catalog";
import { CategoriesTable } from "@/components/categories/categories-table";
import { CategoryDeleteDialog } from "@/components/categories/category-delete-dialog";
import { CategoryFormDialog } from "@/components/categories/category-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  invalidateCategoriesAndDashboard,
  useCategoriesQuery,
} from "@/hooks/use-app-queries";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  categoriesService,
  type CategoryDto,
  type ListCategoriesMetaDto,
} from "@/services/categories.service";

type StatusFilter = CategoryStatus | "ALL";

export default function CategoriesPage() {
  const queryClient = useQueryClient();
  const {
    data: allCategoriesResponse,
    error: categoriesError,
  } = useCategoriesQuery();

  const [remoteCategories, setRemoteCategories] = useState<CategoryDto[]>([]);
  const [remoteMeta, setRemoteMeta] = useState<ListCategoriesMetaDto | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ACTIVE");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState<CategoryDto | null>(
    null,
  );
  const [categoryToDelete, setCategoryToDelete] = useState<CategoryDto | null>(
    null,
  );
  const [togglingCategoryId, setTogglingCategoryId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  useEffect(() => {
    if (categoriesError instanceof ApiClientError && categoriesError.status !== 401) {
      toast.error(categoriesError.message);
    }
  }, [categoriesError]);

  const canFilterLocally =
    Boolean(allCategoriesResponse) &&
    (allCategoriesResponse?.meta?.total ?? 0) <=
      (allCategoriesResponse?.meta?.pageSize ?? 100);

  const reloadCategories = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
    void invalidateCategoriesAndDashboard(queryClient);
  }, [queryClient]);

  useEffect(() => {
    if (canFilterLocally) return;
    let active = true;
    categoriesService
      .listCategories({
        pageSize: 100,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        search: debouncedSearchTerm || undefined,
      })
      .then((response) => {
        if (!active) return;
        setRemoteCategories(response.items);
        if (response.meta) {
          setRemoteMeta(response.meta);
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiClientError && error.status !== 401) {
          toast.error(error.message);
        }
      });

    return () => {
      active = false;
    };
  }, [canFilterLocally, statusFilter, debouncedSearchTerm, refreshTick]);

  const filteredCategories = useMemo(() => {
    if (!canFilterLocally) return remoteCategories;
    const allItems = allCategoriesResponse?.items ?? [];
    const normalizedSearch = debouncedSearchTerm.toLowerCase();
    return allItems.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (normalizedSearch && !item.name.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      return true;
    });
  }, [
    allCategoriesResponse?.items,
    canFilterLocally,
    debouncedSearchTerm,
    remoteCategories,
    statusFilter,
  ]);

  const meta: ListCategoriesMetaDto = canFilterLocally
    ? {
        page: 1,
        pageSize: 100,
        total: filteredCategories.length,
        totalPages: 1,
        activeCount: allCategoriesResponse?.meta?.activeCount ?? 0,
        inactiveCount: allCategoriesResponse?.meta?.inactiveCount ?? 0,
        customCount: allCategoriesResponse?.meta?.customCount ?? 0,
      }
    : (remoteMeta ?? {
        page: 1,
        pageSize: 100,
        total: 0,
        totalPages: 1,
        activeCount: 0,
        inactiveCount: 0,
        customCount: 0,
      });

  const activeCount = meta.activeCount;
  const inactiveCount = meta.inactiveCount;
  const customCount = meta.customCount;
  const totalCount = activeCount + inactiveCount;

  const hasActiveFilters = Boolean(
    searchTerm.trim() || statusFilter !== "ACTIVE",
  );

  const clearFilters = () => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setStatusFilter("ACTIVE");
  };

  const openCreateDialog = () => {
    setCategoryToEdit(null);
    setDialogOpen(true);
  };

  const openEditDialog = (category: CategoryDto) => {
    setCategoryToEdit(category);
    setDialogOpen(true);
  };

  const handleToggleStatus = async (category: CategoryDto) => {
    if (togglingCategoryId === category.id) return;
    setTogglingCategoryId(category.id);
    try {
      const updated =
        category.status === "ACTIVE"
          ? await categoriesService.deactivateCategory(category.id)
          : await categoriesService.reactivateCategory(category.id);

      toast.success(
        updated.status === "ACTIVE"
          ? `Categoria "${updated.name}" reativada.`
          : `Categoria "${updated.name}" desativada.`,
      );
      reloadCategories();
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível alterar o status da categoria.",
      );
    } finally {
      setTogglingCategoryId((current) =>
        current === category.id ? null : current,
      );
    }
  };

  const handleRequestDeleteCategory = (category: CategoryDto) => {
    setCategoryToDelete(category);
  };

  return (
    <section
      aria-label="Categorias financeiras"
      className="mx-auto w-full max-w-[1440px] space-y-6"
    >
        {/* Cabeçalho consolidado com filtro de status, ação e métricas */}
        <Card size="sm">
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Organização financeira
                  </span>
                  <Badge variant="outline">
                    {activeCount} {activeCount === 1 ? "ativa" : "ativas"}
                  </Badge>
                  {inactiveCount > 0 ? (
                    <Badge variant="muted">
                      {inactiveCount}{" "}
                      {inactiveCount === 1 ? "inativa" : "inativas"}
                    </Badge>
                  ) : null}
                </div>

                <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  Categorias
                </h2>
              </div>

              <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {/* Filtro de status similar ao módulo de contas */}
                <div
                  role="group"
                  aria-label="Filtrar categorias por status"
                  className="inline-flex w-full items-center justify-between rounded-full border border-border bg-muted/60 p-1 sm:w-auto sm:justify-start"
                >
                  {(
                    [
                      { key: "ACTIVE", label: "Ativas" },
                      { key: "INACTIVE", label: "Inativas" },
                      { key: "ALL", label: "Todas" },
                    ] as const
                  ).map((option) => {
                    const active = statusFilter === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setStatusFilter(option.key)}
                        aria-pressed={active}
                        className={cn(
                          "flex-1 cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:flex-initial sm:py-1",
                          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          active
                            ? "bg-card text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                <Button
                  type="button"
                  onClick={openCreateDialog}
                  className="w-full sm:w-auto"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Nova categoria
                </Button>
              </div>
            </div>

            {/* Faixa padronizada de métricas */}
            <div className="@container">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 @[760px]:grid-cols-4">
                <AccountMetricCard
                  label="Total cadastradas"
                  value={totalCount}
                  valueFormat="integer"
                />
                <AccountMetricCard
                  label="Ativas"
                  value={activeCount}
                  valueFormat="integer"
                  tone="positive"
                />
                <AccountMetricCard
                  label="Inativas"
                  value={inactiveCount}
                  valueFormat="integer"
                  tone={inactiveCount > 0 ? "warning" : "neutral"}
                />
                <AccountMetricCard
                  label="Personalizadas"
                  value={customCount}
                  valueFormat="integer"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Barra de busca */}
        <Card size="sm">
          <CardContent className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Pesquisar categoria pelo nome..."
                aria-label="Buscar categoria pelo nome"
                className={cn(
                  "rounded-full pl-10",
                  searchTerm.length > 0 && "pr-9",
                )}
              />
              {searchTerm.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setDebouncedSearchTerm("");
                  }}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-xs text-muted-foreground">
                Exibindo{" "}
                <strong className="font-semibold text-foreground">
                  {filteredCategories.length}
                </strong>{" "}
                de{" "}
                <strong className="font-semibold text-foreground">
                  {meta.total}
                </strong>{" "}
                categorias
              </span>

              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={clearFilters}
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Limpar filtros
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Tabela de categorias */}
        <CategoriesTable
          categories={filteredCategories}
          hasActiveFilters={hasActiveFilters}
          togglingCategoryId={togglingCategoryId}
          onEditCategory={openEditDialog}
          onToggleCategoryStatus={handleToggleStatus}
          onDeleteCategory={handleRequestDeleteCategory}
          onClearFilters={clearFilters}
        />

        {/* Modal de criação / edição de categoria */}
        <CategoryFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          categoryToEdit={categoryToEdit}
          onSaved={reloadCategories}
        />

        {/* Modal de confirmação de exclusão com alerta e contagens de impacto */}
        <CategoryDeleteDialog
          category={categoryToDelete}
          onOpenChange={(open) => {
            if (!open) setCategoryToDelete(null);
          }}
          onDeleted={reloadCategories}
        />
    </section>
  );
}
