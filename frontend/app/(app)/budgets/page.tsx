"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import toast from "react-hot-toast";

import { AccountMetricCard } from "@/components/accounts/account-metric-card";
import {
  formatCompetenceLabel,
  shiftCompetence,
} from "@/components/budgets/budget-catalog";
import { BudgetFormDialog } from "@/components/budgets/budget-form-dialog";
import { BudgetsGrid } from "@/components/budgets/budgets-grid";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategoriesQuery } from "@/hooks/use-app-queries";
import {
  formatDisplayCurrency,
  toggleHideValuesPreference,
  useHideValuesPreference,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  budgetsService,
  type BudgetAlertStatusFilter,
  type BudgetDto,
  type BudgetSortBy,
  type BudgetSortOrder,
  type ListBudgetsMetaDto,
} from "@/services/budgets.service";

type SortOptionValue =
  | "usagePercentage-desc"
  | "limitAmount-desc"
  | "spentAmount-desc"
  | "categoryName-asc";

const SORT_OPTIONS: Record<SortOptionValue, string> = {
  "usagePercentage-desc": "Maior consumo (%)",
  "limitAmount-desc": "Maior limite",
  "spentAmount-desc": "Maior gasto",
  "categoryName-asc": "Categoria (A–Z)",
};

const PAGE_SIZE = 50;

function getCurrentCompetence() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export default function BudgetsPage() {
  const queryClient = useQueryClient();
  const hideValues = useHideValuesPreference();
  const currentCompetence = useMemo(() => getCurrentCompetence(), []);

  const [competence, setCompetence] = useState(currentCompetence);
  const { categories } = useCategoriesQuery();
  const [budgets, setBudgets] = useState<BudgetDto[]>([]);
  const [extraBudgetedCategoryIds, setExtraBudgetedCategoryIds] = useState<Set<string> | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [meta, setMeta] = useState<ListBudgetsMetaDto>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    year: currentCompetence.year,
    month: currentCompetence.month,
    totalLimit: 0,
    totalSpent: 0,
    totalPending: 0,
    totalRemaining: 0,
    overallPercentage: 0,
    onTrackCount: 0,
    warningCount: 0,
    exceededCount: 0,
  });

  const [page, setPage] = useState(1);
  const [alertFilter, setAlertFilter] =
    useState<BudgetAlertStatusFilter>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [sortOption, setSortOption] =
    useState<SortOptionValue>("usagePercentage-desc");
  const [refreshTick, setRefreshTick] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [budgetToEdit, setBudgetToEdit] = useState<BudgetDto | null>(null);
  const [budgetToDelete, setBudgetToDelete] = useState<BudgetDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCopying, setIsCopying] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const [sortBy, sortOrder] = useMemo<[BudgetSortBy, BudgetSortOrder]>(() => {
    const [field, order] = sortOption.split("-") as [
      BudgetSortBy,
      BudgetSortOrder,
    ];
    return [field, order];
  }, [sortOption]);

  const reloadBudgets = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
    setExtraBudgetedCategoryIds(null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.onboarding });
  }, [queryClient]);

  const canDeriveBudgetedIdsFromList =
    alertFilter === "ALL" &&
    !debouncedSearchTerm &&
    meta.totalPages <= 1;

  useEffect(() => {
    let active = true;
    budgetsService
      .list({
        year: competence.year,
        month: competence.month,
        page,
        pageSize: PAGE_SIZE,
        alertStatus: alertFilter,
        search: debouncedSearchTerm || undefined,
        sortBy,
        sortOrder,
      })
      .then((response) => {
        if (!active) return;
        if (
          response.items.length === 0 &&
          page > 1 &&
          response.meta &&
          response.meta.totalPages < page
        ) {
          setPage(Math.max(1, response.meta.totalPages));
          return;
        }
        setBudgets(response.items);
        if (response.meta) {
          setMeta(response.meta);
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiClientError && error.status !== 401) {
          toast.error(error.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    competence.year,
    competence.month,
    page,
    alertFilter,
    debouncedSearchTerm,
    sortBy,
    sortOrder,
    refreshTick,
  ]);

  // Busca o conjunto completo de categorias orçadas sob demanda apenas ao abrir o modal
  // de criação quando a grade atual está filtrada ou paginada.
  useEffect(() => {
    if (!dialogOpen || budgetToEdit || canDeriveBudgetedIdsFromList) {
      return;
    }

    let active = true;
    budgetsService
      .list({
        year: competence.year,
        month: competence.month,
        page: 1,
        pageSize: 100,
        alertStatus: "ALL",
      })
      .then((response) => {
        if (!active) return;
        setExtraBudgetedCategoryIds(
          new Set(response.items.map((item) => item.categoryId)),
        );
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [
    dialogOpen,
    budgetToEdit,
    canDeriveBudgetedIdsFromList,
    competence.year,
    competence.month,
    refreshTick,
  ]);

  const budgetedCategoryIds = useMemo(() => {
    if (canDeriveBudgetedIdsFromList) {
      return new Set(budgets.map((item) => item.categoryId));
    }
    return (
      extraBudgetedCategoryIds ??
      new Set(budgets.map((item) => item.categoryId))
    );
  }, [budgets, canDeriveBudgetedIdsFromList, extraBudgetedCategoryIds]);

  const isCurrentMonth =
    competence.year === currentCompetence.year &&
    competence.month === currentCompetence.month;

  const hasActiveFilters = Boolean(searchTerm.trim() || alertFilter !== "ALL");
  const alertCount = meta.warningCount + meta.exceededCount;

  const clearFilters = () => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setAlertFilter("ALL");
    setPage(1);
  };

  const handleShiftMonth = (delta: number) => {
    setCompetence((prev) => shiftCompetence(prev.year, prev.month, delta));
    setPage(1);
  };

  const openCreateDialog = () => {
    setBudgetToEdit(null);
    setDialogOpen(true);
  };

  const openEditDialog = (budget: BudgetDto) => {
    setBudgetToEdit(budget);
    setDialogOpen(true);
  };

  const handleCopyPrevious = async () => {
    if (isCopying) return;
    setIsCopying(true);
    try {
      const result = await budgetsService.copyPrevious({
        year: competence.year,
        month: competence.month,
      });
      if (result.copiedCount === 0) {
        toast(
          result.skippedCount > 0
            ? "Nenhum orçamento novo copiado (os orçamentos do mês anterior já existem ou pertencem a categorias inativas)."
            : "Não há orçamentos cadastrados no mês anterior para copiar.",
        );
      } else {
        toast.success(
          `${result.copiedCount} ${
            result.copiedCount === 1
              ? "orçamento copiado"
              : "orçamentos copiados"
          } de ${formatCompetenceLabel(result.sourceYear, result.sourceMonth)}.`,
        );
        reloadBudgets();
      }
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível copiar os orçamentos do mês anterior.",
      );
    } finally {
      setIsCopying(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!budgetToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await budgetsService.remove(budgetToDelete.id);
      toast.success(
        `Orçamento de "${budgetToDelete.category.name}" excluído.`,
      );
      setBudgetToDelete(null);
      if (budgets.length <= 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        reloadBudgets();
      }
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível excluir o orçamento.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section
      aria-label="Orçamentos"
      className="mx-auto w-full max-w-[1440px] space-y-6"
    >
        {/* Cabeçalho consolidado com seletor de mês, ações e métricas */}
        <Card size="sm">
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Planejamento mensal
                  </span>
                  {meta.onTrackCount > 0 ? (
                    <Badge variant="success">
                      {meta.onTrackCount} no limite
                    </Badge>
                  ) : null}
                  {meta.warningCount > 0 ? (
                    <Badge variant="warning">
                      {meta.warningCount} em atenção
                    </Badge>
                  ) : null}
                  {meta.exceededCount > 0 ? (
                    <Badge variant="destructive">
                      {meta.exceededCount}{" "}
                      {meta.exceededCount === 1 ? "estourado" : "estourados"}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    Orçamentos
                  </h2>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={toggleHideValuesPreference}
                    aria-label={
                      hideValues ? "Exibir valores" : "Ocultar valores"
                    }
                    title={hideValues ? "Exibir valores" : "Ocultar valores"}
                  >
                    {hideValues ? (
                      <Eye className="size-4" aria-hidden="true" />
                    ) : (
                      <EyeOff className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {/* Navegador de competência mensal */}
                <div className="inline-flex items-center justify-between gap-1 rounded-full border border-border bg-muted/50 px-1.5 py-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleShiftMonth(-1)}
                    aria-label="Mês anterior"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </Button>
                  <span className="min-w-[130px] text-center text-xs font-semibold text-foreground sm:text-sm">
                    {formatCompetenceLabel(competence.year, competence.month)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleShiftMonth(1)}
                    aria-label="Próximo mês"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                {!isCurrentMonth ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCompetence(currentCompetence);
                      setPage(1);
                    }}
                    className="w-full sm:w-auto"
                  >
                    Mês atual
                  </Button>
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  disabled={isCopying}
                  onClick={handleCopyPrevious}
                  className="w-full sm:w-auto"
                >
                  <Copy className="size-4" aria-hidden="true" />
                  {isCopying ? "Copiando..." : "Copiar mês anterior"}
                </Button>

                <Button
                  type="button"
                  onClick={openCreateDialog}
                  className="w-full sm:w-auto"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Novo orçamento
                </Button>
              </div>
            </div>

            {/* Faixa padronizada de métricas */}
            <div className="@container">
              <div className="grid grid-cols-1 gap-3 @[360px]:grid-cols-2 @[760px]:grid-cols-4">
                <AccountMetricCard
                  label="Total planejado"
                  value={meta.totalLimit}
                  valueFormat="currency"
                  hideValue={hideValues}
                />
                <AccountMetricCard
                  label="Total gasto"
                  value={meta.totalSpent}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone={
                    meta.totalSpent > meta.totalLimit && meta.totalLimit > 0
                      ? "negative"
                      : "neutral"
                  }
                />
                <AccountMetricCard
                  label={meta.totalRemaining >= 0 ? "Disponível" : "Excedido"}
                  value={Math.abs(meta.totalRemaining)}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone={meta.totalRemaining >= 0 ? "positive" : "negative"}
                />
                <AccountMetricCard
                  label="Em alerta (≥ 80%)"
                  value={alertCount}
                  valueFormat="integer"
                  tone={
                    meta.exceededCount > 0
                      ? "negative"
                      : meta.warningCount > 0
                        ? "warning"
                        : "neutral"
                  }
                />
              </div>
            </div>

            {meta.totalPending > 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Despesas pendentes em categorias orçadas neste mês:{" "}
                  <strong className="font-semibold tabular-nums">
                    {formatDisplayCurrency(meta.totalPending, hideValues)}
                  </strong>{" "}
                  (não somadas ao total gasto).
                </span>
              </p>
            ) : null}
          </CardContent>
        </Card>

        {/* Barra de busca, status e ordenação */}
        <Card size="sm">
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_minmax(190px,220px)] xl:items-center">
              {/* Busca textual */}
              <div className="relative min-w-0">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={searchTerm}
                  maxLength={80}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar por categoria ou observação..."
                  aria-label="Buscar orçamento por categoria ou observação"
                  className="pl-9 text-base sm:text-sm"
                />
              </div>

              {/* Filtro por status de alerta */}
              <div
                role="group"
                aria-label="Filtrar orçamentos por status"
                className="grid w-full grid-cols-2 gap-1 rounded-xl border border-border bg-muted/50 p-1 sm:inline-flex sm:items-center sm:justify-between md:order-3 md:col-span-2 xl:order-2 xl:col-span-1 xl:w-auto"
              >
                {(
                  [
                    { key: "ALL", label: "Todos" },
                    { key: "ON_TRACK", label: "No limite" },
                    { key: "WARNING", label: "Atenção" },
                    { key: "EXCEEDED", label: "Estourados" },
                  ] as const
                ).map((option) => {
                  const active = alertFilter === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => {
                        setAlertFilter(option.key);
                        setPage(1);
                      }}
                      aria-pressed={active}
                      className={cn(
                        "min-h-9 flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-8",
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

              {/* Ordenação */}
              <div className="min-w-0 md:order-2 xl:order-3">
                <Select
                  value={sortOption}
                  items={SORT_OPTIONS}
                  onValueChange={(value) => {
                    if (
                      value === "usagePercentage-desc" ||
                      value === "limitAmount-desc" ||
                      value === "spentAmount-desc" ||
                      value === "categoryName-asc"
                    ) {
                      setSortOption(value);
                      setPage(1);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Ordenar orçamentos">
                    <SelectValue placeholder="Ordenar por" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usagePercentage-desc">
                      Maior consumo (%)
                    </SelectItem>
                    <SelectItem value="limitAmount-desc">Maior limite</SelectItem>
                    <SelectItem value="spentAmount-desc">Maior gasto</SelectItem>
                    <SelectItem value="categoryName-asc">
                      Categoria (A–Z)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col items-stretch justify-between gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <span className="text-xs text-muted-foreground">
                Exibindo{" "}
                <strong className="font-semibold text-foreground">
                  {budgets.length}
                </strong>{" "}
                de{" "}
                <strong className="font-semibold text-foreground">
                  {meta.total}
                </strong>{" "}
                orçamentos em{" "}
                <strong className="font-semibold text-foreground">
                  {formatCompetenceLabel(competence.year, competence.month)}
                </strong>
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="h-9 w-full gap-1.5 sm:w-auto"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Limpar filtros
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Grade responsiva de cards */}
        <BudgetsGrid
          budgets={budgets}
          hideValues={hideValues}
          hasActiveFilters={hasActiveFilters}
          isLoading={isLoading}
          isCopying={isCopying}
          onCreateClick={openCreateDialog}
          onCopyPreviousClick={handleCopyPrevious}
          onEditBudget={openEditDialog}
          onRequestDelete={setBudgetToDelete}
          onClearFilters={clearFilters}
        />

        {/* Paginação quando houver mais de uma página */}
        {meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
            <span>
              Página{" "}
              <strong className="font-semibold text-foreground">
                {meta.page}
              </strong>{" "}
              de{" "}
              <strong className="font-semibold text-foreground">
                {meta.totalPages}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={meta.page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={meta.page >= meta.totalPages}
                onClick={() =>
                  setPage((prev) => Math.min(meta.totalPages, prev + 1))
                }
              >
                Próxima
              </Button>
            </div>
          </div>
        ) : null}

        {/* Modal de criação e edição */}
        <BudgetFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          budgetToEdit={budgetToEdit}
          year={competence.year}
          month={competence.month}
          categories={categories}
          budgetedCategoryIds={budgetedCategoryIds}
          onSaved={reloadBudgets}
        />

        {/* Modal de confirmação de exclusão */}
        <Dialog
          open={Boolean(budgetToDelete)}
          onOpenChange={(open) => {
            if (!open && !isDeleting) {
              setBudgetToDelete(null);
            }
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Excluir orçamento?</DialogTitle>
              <DialogDescription>
                O limite planejado para{" "}
                <strong>{budgetToDelete?.category.name ?? ""}</strong> em{" "}
                <strong>
                  {budgetToDelete
                    ? formatCompetenceLabel(
                        budgetToDelete.year,
                        budgetToDelete.month,
                      )
                    : ""}
                </strong>{" "}
                será removido. Suas transações não serão afetadas.
              </DialogDescription>
            </DialogHeader>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                autoFocus
                disabled={isDeleting}
                onClick={() => setBudgetToDelete(null)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="w-full sm:w-auto"
              >
                {isDeleting ? "Excluindo..." : "Excluir orçamento"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </section>
  );
}
