"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, RotateCcw, Search, X } from "lucide-react";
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
} from "@/components/ui/select";
import {
  invalidateOnboarding,
  useAccountsQuery,
  useCategoriesQuery,
} from "@/hooks/use-app-queries";
import { useHideValuesPreference } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  recurringTransactionsService,
  type ListRecurringTransactionsMetaDto,
  type RecurringTransactionDto,
  type RecurringTransactionStatusFilter,
  type RecurringTransactionType,
} from "@/services/recurring-transactions.service";

type TypeFilterValue = "ALL" | RecurringTransactionType;

const FILTER_CHIP_BASE_CLASS =
  "h-9 w-full min-w-0 gap-1.5 rounded-full border px-3 py-0 text-xs font-medium shadow-none transition-colors md:w-auto md:shrink-0 md:px-3.5";
const FILTER_CHIP_IDLE_CLASS =
  "border-border/80 bg-muted/65 text-foreground hover:bg-muted dark:border-white/10 dark:bg-muted/75 dark:hover:bg-muted";
const FILTER_CHIP_ACTIVE_CLASS =
  "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 dark:border-accent/45 dark:bg-accent/15 dark:text-accent dark:hover:bg-accent/20";

const TYPE_ITEMS: Record<TypeFilterValue, string> = {
  ALL: "Todos os tipos",
  INCOME: "Receitas",
  EXPENSE: "Despesas",
  TRANSFER: "Transferências",
};

const STATUS_ITEMS: Record<RecurringTransactionStatusFilter, string> = {
  ACTIVE: "Ativas",
  INACTIVE: "Inativas",
  CLOSED: "Encerradas",
  ALL: "Todos os status",
};

const STATUS_CHIP_LABELS: Record<RecurringTransactionStatusFilter, string> = {
  ACTIVE: "Ativas",
  INACTIVE: "Inativas",
  CLOSED: "Encerradas",
  ALL: "Todas",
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
        sortBy: "nextRunDate",
        sortOrder: "asc",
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

  const accountItemsRecord = useMemo<Record<string, string>>(
    () => ({
      ALL: "Todas as contas",
      ...Object.fromEntries(
        accounts.map((account) => [account.id, account.name]),
      ),
    }),
    [accounts],
  );

  const typeChipLabel =
    typeFilter === "ALL" ? "Tipo" : (TYPE_ITEMS[typeFilter] ?? "Tipo");
  const statusChipLabel = STATUS_CHIP_LABELS[statusFilter] ?? "Status";
  const accountChipLabel =
    accountFilter === "ALL"
      ? "Conta"
      : (accountItemsRecord[accountFilter] ?? "Conta");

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
        {/* Cabeçalho consolidado com ação e métricas */}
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
                </div>
              </div>

              <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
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
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 @[760px]:grid-cols-4">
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

        {/* Barra de busca e filtros horizontais em pílula */}
        <Card size="sm">
          <CardContent className="space-y-3">
            {/* Busca em linha cheia */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={searchTerm}
                maxLength={80}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
                placeholder="Pesquisar por nome ou descrição..."
                aria-label="Pesquisar recorrência por nome ou descrição"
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
                    setPage(1);
                  }}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Faixa horizontal de filtros alinhada à barra de pesquisa */}
            <div
              role="group"
              aria-label="Filtros de recorrências"
              className="grid grid-cols-3 gap-2 md:flex md:flex-wrap md:items-center"
            >
              {/* Tipo */}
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
                <SelectTrigger
                  aria-label="Filtrar por tipo"
                  className={cn(
                    FILTER_CHIP_BASE_CLASS,
                    typeFilter !== "ALL"
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="min-w-0 truncate md:max-w-[120px]">
                    {typeChipLabel}
                  </span>
                </SelectTrigger>
                <SelectContent className="min-w-44">
                  <SelectItem value="ALL">Todos os tipos</SelectItem>
                  <SelectItem value="INCOME">Receitas</SelectItem>
                  <SelectItem value="EXPENSE">Despesas</SelectItem>
                  <SelectItem value="TRANSFER">Transferências</SelectItem>
                </SelectContent>
              </Select>

              {/* Status */}
              <Select
                value={statusFilter}
                items={STATUS_ITEMS}
                onValueChange={(value) => {
                  if (
                    value === "ACTIVE" ||
                    value === "INACTIVE" ||
                    value === "CLOSED" ||
                    value === "ALL"
                  ) {
                    setStatusFilter(value);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger
                  aria-label="Filtrar por status"
                  className={cn(
                    FILTER_CHIP_BASE_CLASS,
                    statusFilter !== "ACTIVE"
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="min-w-0 truncate md:max-w-[120px]">
                    {statusChipLabel}
                  </span>
                </SelectTrigger>
                <SelectContent className="min-w-44">
                  <SelectItem value="ACTIVE">Ativas</SelectItem>
                  <SelectItem value="INACTIVE">Inativas</SelectItem>
                  <SelectItem value="CLOSED">Encerradas</SelectItem>
                  <SelectItem value="ALL">Todos os status</SelectItem>
                </SelectContent>
              </Select>

              {/* Conta vinculada */}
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
                <SelectTrigger
                  aria-label="Filtrar por conta"
                  className={cn(
                    FILTER_CHIP_BASE_CLASS,
                    accountFilter !== "ALL"
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="min-w-0 truncate md:max-w-[130px]">
                    {accountChipLabel}
                  </span>
                </SelectTrigger>
                <SelectContent className="min-w-48">
                  <SelectItem value="ALL">Todas as contas</SelectItem>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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
