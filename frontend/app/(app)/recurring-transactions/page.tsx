"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Plus, RotateCcw, Search } from "lucide-react";
import toast from "react-hot-toast";

import { AccountMetricCard } from "@/components/accounts/account-metric-card";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { RecurringProcessNowDialog } from "@/components/recurring-transactions/recurring-process-now-dialog";
import { RecurringTransactionFormDialog } from "@/components/recurring-transactions/recurring-transaction-form-dialog";
import { RecurringTransactionsGrid } from "@/components/recurring-transactions/recurring-transactions-grid";
import { queryKeys } from "@/lib/query-keys";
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
import {
  invalidateOnboarding,
  useAccountsQuery,
  useCategoriesQuery,
} from "@/hooks/use-app-queries";
import {
  toggleHideValuesPreference,
  useHideValuesPreference,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  recurringTransactionsService,
  type ListRecurringTransactionsMetaDto,
  type RecurringSortOrder,
  type RecurringTransactionDto,
  type RecurringTransactionSortBy,
  type RecurringTransactionStatusFilter,
  type RecurringTransactionType,
} from "@/services/recurring-transactions.service";

type TypeFilterValue = "ALL" | RecurringTransactionType;
type SortOptionValue =
  | "nextRunDate-asc"
  | "amount-desc"
  | "amount-asc"
  | "name-asc";

const SORT_OPTIONS: Record<SortOptionValue, string> = {
  "nextRunDate-asc": "Próxima ocorrência",
  "amount-desc": "Maior valor",
  "amount-asc": "Menor valor",
  "name-asc": "Nome (A–Z)",
};

const TYPE_ITEMS: Record<TypeFilterValue, string> = {
  ALL: "Todos os tipos",
  INCOME: "Receitas",
  EXPENSE: "Despesas",
  TRANSFER: "Transferências",
};

const PAGE_SIZE = 50;

export default function RecurringTransactionsPage() {
  const hideValues = useHideValuesPreference();
  const queryClient = useQueryClient();
  const { fetchNotifications } = useNotifications();

  const { accounts } = useAccountsQuery();
  const { categories } = useCategoriesQuery();
  const [recurringTransactions, setRecurringTransactions] = useState<
    RecurringTransactionDto[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [meta, setMeta] = useState<ListRecurringTransactionsMetaDto>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    activeCount: 0,
    inactiveCount: 0,
    closedCount: 0,
    totalActiveIncome: 0,
    totalActiveExpense: 0,
  });

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] =
    useState<RecurringTransactionStatusFilter>("ACTIVE");
  const [typeFilter, setTypeFilter] = useState<TypeFilterValue>("ALL");
  const [accountFilter, setAccountFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [sortOption, setSortOption] =
    useState<SortOptionValue>("nextRunDate-asc");
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [recurringToEdit, setRecurringToEdit] =
    useState<RecurringTransactionDto | null>(null);
  const [recurringToProcessNow, setRecurringToProcessNow] =
    useState<RecurringTransactionDto | null>(null);
  const [pendingStatusId, setPendingStatusId] = useState<string | null>(null);
  const [recurringToDelete, setRecurringToDelete] =
    useState<RecurringTransactionDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [sortBy, sortOrder] = useMemo<
    [RecurringTransactionSortBy, RecurringSortOrder]
  >(() => {
    const [field, order] = sortOption.split("-") as [
      RecurringTransactionSortBy,
      RecurringSortOrder,
    ];
    return [field, order];
  }, [sortOption]);

  const reloadRecurringTransactions = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
    void invalidateOnboarding(queryClient);
  }, [queryClient]);

  const invalidateRelatedCaches = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    void fetchNotifications(true, true);
  }, [queryClient, fetchNotifications]);

  const handleSavedRecurring = useCallback(() => {
    invalidateRelatedCaches();
    reloadRecurringTransactions();
  }, [invalidateRelatedCaches, reloadRecurringTransactions]);

  const handleProcessedNow = useCallback(() => {
    invalidateRelatedCaches();
    if (
      statusFilter === "ACTIVE" &&
      recurringTransactions.length <= 1 &&
      page > 1
    ) {
      setPage((prev) => Math.max(1, prev - 1));
    } else {
      reloadRecurringTransactions();
    }
  }, [
    invalidateRelatedCaches,
    page,
    recurringTransactions.length,
    reloadRecurringTransactions,
    statusFilter,
  ]);

  useEffect(() => {
    let active = true;
    recurringTransactionsService
      .list({
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        accountId: accountFilter === "ALL" ? undefined : accountFilter,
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
        setRecurringTransactions(response.items);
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
    page,
    statusFilter,
    typeFilter,
    accountFilter,
    debouncedSearchTerm,
    sortBy,
    sortOrder,
    refreshTick,
  ]);

  const accountsById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const accountItemsRecord = useMemo(
    () => ({
      ALL: "Todas as contas",
      ...Object.fromEntries(
        accounts.map((account) => [account.id, account.name]),
      ),
    }),
    [accounts],
  );

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      statusFilter !== "ACTIVE" ||
      typeFilter !== "ALL" ||
      accountFilter !== "ALL",
  );

  const clearFilters = () => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setStatusFilter("ACTIVE");
    setTypeFilter("ALL");
    setAccountFilter("ALL");
    setPage(1);
  };

  const openCreateDialog = () => {
    setRecurringToEdit(null);
    setDialogOpen(true);
  };

  const openEditDialog = (item: RecurringTransactionDto) => {
    setRecurringToEdit(item);
    setDialogOpen(true);
  };

  const handleToggleStatus = async (item: RecurringTransactionDto) => {
    if (pendingStatusId) return;
    setPendingStatusId(item.id);
    try {
      const updated =
        item.status === "ACTIVE"
          ? await recurringTransactionsService.deactivate(item.id)
          : await recurringTransactionsService.reactivate(item.id);

      toast.success(
        updated.status === "ACTIVE"
          ? `Recorrência "${updated.name}" reativada.`
          : `Recorrência "${updated.name}" desativada.`,
      );
      if (
        statusFilter !== "ALL" &&
        recurringTransactions.length <= 1 &&
        page > 1
      ) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        reloadRecurringTransactions();
      }
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível alterar o status da recorrência.",
      );
    } finally {
      setPendingStatusId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!recurringToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await recurringTransactionsService.remove(recurringToDelete.id);
      toast.success(`Recorrência "${recurringToDelete.name}" excluída.`);
      setRecurringToDelete(null);
      if (recurringTransactions.length <= 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        reloadRecurringTransactions();
      }
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível excluir a recorrência.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section
      aria-label="Transações recorrentes"
      className="mx-auto w-full max-w-[1440px] space-y-6"
    >
        {/* Cabeçalho consolidado com filtro de status, ocultar valores, ação e métricas */}
        <Card size="sm">
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Automação financeira
                  </span>
                  <Badge variant="outline">
                    {meta.activeCount}{" "}
                    {meta.activeCount === 1 ? "ativa" : "ativas"}
                  </Badge>
                  {meta.inactiveCount > 0 ? (
                    <Badge variant="muted">
                      {meta.inactiveCount}{" "}
                      {meta.inactiveCount === 1 ? "inativa" : "inativas"}
                    </Badge>
                  ) : null}
                  {meta.closedCount > 0 ? (
                    <Badge variant="outline">
                      {meta.closedCount}{" "}
                      {meta.closedCount === 1 ? "encerrada" : "encerradas"}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    Recorrências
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
                {/* Filtro rápido de status */}
                <div
                  role="group"
                  aria-label="Filtrar recorrências por status"
                  className="inline-flex w-full items-center justify-between rounded-full border border-border bg-muted/60 p-1 sm:w-auto sm:justify-start"
                >
                  {(
                    [
                      { key: "ACTIVE", label: "Ativas" },
                      { key: "INACTIVE", label: "Inativas" },
                      { key: "CLOSED", label: "Encerradas" },
                      { key: "ALL", label: "Todas" },
                    ] as const
                  ).map((option) => {
                    const active = statusFilter === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => {
                          setStatusFilter(option.key);
                          setPage(1);
                        }}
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
                  Nova recorrência
                </Button>
              </div>
            </div>

            {/* Faixa padronizada de métricas */}
            <div className="@container">
              <div className="grid grid-cols-1 gap-3 @[360px]:grid-cols-2 @[760px]:grid-cols-4">
                <AccountMetricCard
                  label="Regras ativas"
                  value={meta.activeCount}
                  valueFormat="integer"
                />
                <AccountMetricCard
                  label="Receitas ativas"
                  value={meta.totalActiveIncome}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone="positive"
                />
                <AccountMetricCard
                  label="Despesas ativas"
                  value={meta.totalActiveExpense}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone="negative"
                />
                <AccountMetricCard
                  label="Inativas"
                  value={meta.inactiveCount}
                  valueFormat="integer"
                  tone={meta.inactiveCount > 0 ? "warning" : "neutral"}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Barra de busca e filtros */}
        <Card size="sm">
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Busca textual por nome ou descrição */}
              <div className="relative">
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
                  placeholder="Buscar por nome ou descrição..."
                  aria-label="Buscar recorrência por nome ou descrição"
                  className="pl-9"
                />
              </div>

              {/* Filtro por tipo */}
              <Select
                value={typeFilter}
                items={TYPE_ITEMS}
                onValueChange={(value) => {
                  if (
                    value === "ALL" ||
                    value === "INCOME" ||
                    value === "EXPENSE" ||
                    value === "TRANSFER"
                  ) {
                    setTypeFilter(value);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger aria-label="Filtrar por tipo">
                  <SelectValue placeholder="Tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos os tipos</SelectItem>
                  <SelectItem value="INCOME">Receitas</SelectItem>
                  <SelectItem value="EXPENSE">Despesas</SelectItem>
                  <SelectItem value="TRANSFER">Transferências</SelectItem>
                </SelectContent>
              </Select>

              {/* Filtro por conta vinculada */}
              <Select
                value={accountFilter}
                items={accountItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setAccountFilter(value);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger aria-label="Filtrar por conta">
                  <SelectValue placeholder="Conta" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todas as contas</SelectItem>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Ordenação */}
              <Select
                value={sortOption}
                items={SORT_OPTIONS}
                onValueChange={(value) => {
                  if (
                    value === "nextRunDate-asc" ||
                    value === "amount-desc" ||
                    value === "amount-asc" ||
                    value === "name-asc"
                  ) {
                    setSortOption(value);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger aria-label="Ordenar recorrências">
                  <SelectValue placeholder="Ordenar por" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nextRunDate-asc">
                    Próxima ocorrência
                  </SelectItem>
                  <SelectItem value="amount-desc">Maior valor</SelectItem>
                  <SelectItem value="amount-asc">Menor valor</SelectItem>
                  <SelectItem value="name-asc">Nome (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col items-stretch justify-between gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <span className="text-xs text-muted-foreground">
                Exibindo{" "}
                <strong className="font-semibold text-foreground">
                  {recurringTransactions.length}
                </strong>{" "}
                de{" "}
                <strong className="font-semibold text-foreground">
                  {meta.total}
                </strong>{" "}
                recorrências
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

        {/* Grade exclusiva de cards em todas as larguras de tela */}
        <RecurringTransactionsGrid
          recurringTransactions={recurringTransactions}
          accountsById={accountsById}
          categoriesById={categoriesById}
          hideValues={hideValues}
          hasActiveFilters={hasActiveFilters}
          isLoading={isLoading}
          pendingStatusId={pendingStatusId}
          pendingProcessNowId={recurringToProcessNow?.id ?? null}
          onCreateClick={openCreateDialog}
          onEditRecurring={openEditDialog}
          onToggleStatus={handleToggleStatus}
          onProcessNow={setRecurringToProcessNow}
          onRequestDelete={setRecurringToDelete}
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
        <RecurringTransactionFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          recurringToEdit={recurringToEdit}
          accounts={accounts}
          categories={categories}
          onSaved={handleSavedRecurring}
        />

        {/* Modal de confirmação para processamento manual imediato */}
        <RecurringProcessNowDialog
          open={Boolean(recurringToProcessNow)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              setRecurringToProcessNow(null);
            }
          }}
          recurring={recurringToProcessNow}
          account={
            recurringToProcessNow?.accountId
              ? accountsById.get(recurringToProcessNow.accountId)
              : undefined
          }
          destinationAccount={
            recurringToProcessNow?.destinationAccountId
              ? accountsById.get(recurringToProcessNow.destinationAccountId)
              : undefined
          }
          category={
            recurringToProcessNow?.categoryId
              ? categoriesById.get(recurringToProcessNow.categoryId)
              : undefined
          }
          hideValues={hideValues}
          onProcessed={handleProcessedNow}
        />

        {/* Modal de confirmação para exclusão lógica */}
        <Dialog
          open={Boolean(recurringToDelete)}
          onOpenChange={(open) => {
            if (!open && !isDeleting) {
              setRecurringToDelete(null);
            }
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Excluir recorrência?</DialogTitle>
              <DialogDescription>
                A regra{" "}
                <strong>{recurringToDelete?.name ?? ""}</strong> será removida
                da sua listagem ativa. Lançamentos já registrados anteriormente
                não serão alterados.
              </DialogDescription>
            </DialogHeader>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                autoFocus
                disabled={isDeleting}
                onClick={() => setRecurringToDelete(null)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                loading={isDeleting}
                loadingText="Excluindo..."
                onClick={handleConfirmDelete}
                className="w-full sm:w-auto"
              >
                Excluir recorrência
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </section>
  );
}
