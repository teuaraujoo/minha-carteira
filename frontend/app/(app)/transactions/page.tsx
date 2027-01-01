"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import toast from "react-hot-toast";

import { AccountMetricCard } from "@/components/accounts/account-metric-card";
import { TransactionDeleteDialog } from "@/components/transactions/transaction-delete-dialog";
import { TransactionDetailDialog } from "@/components/transactions/transaction-detail-dialog";
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog";
import {
  TransactionsTable,
  type TransactionSortDirection,
  type TransactionSortField,
} from "@/components/transactions/transactions-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  invalidateAfterTransactionMutation,
  useAccountsQuery,
  useCategoriesQuery,
} from "@/hooks/use-app-queries";
import { useHideValuesPreference } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  transactionsService,
  type TransactionDto,
  type TransactionKind,
  type TransactionListMetaDto,
  type TransactionStatus,
} from "@/services/transactions.service";

type StatusFilterValue = "ALL" | TransactionStatus;
type TypeFilterValue = "ALL" | TransactionKind;
type SortOptionValue = "date-desc" | "date-asc" | "amount-desc" | "amount-asc";

const SORT_OPTIONS: Record<SortOptionValue, string> = {
  "date-desc": "Data (mais recente)",
  "date-asc": "Data (mais antiga)",
  "amount-desc": "Valor (maior primeiro)",
  "amount-asc": "Valor (menor primeiro)",
};

const SORT_CHIP_LABELS: Record<SortOptionValue, string> = {
  "date-desc": "Ordenar",
  "date-asc": "Mais antigas",
  "amount-desc": "Maior valor",
  "amount-asc": "Menor valor",
};

const FILTER_CHIP_BASE_CLASS =
  "h-9 w-auto shrink-0 gap-1.5 rounded-full border px-3.5 py-0 text-xs font-medium shadow-none transition-colors";
const FILTER_CHIP_IDLE_CLASS =
  "border-border/80 bg-muted/65 text-foreground hover:bg-muted dark:border-white/10 dark:bg-muted/75 dark:hover:bg-muted";
const FILTER_CHIP_ACTIVE_CLASS =
  "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 dark:border-accent/45 dark:bg-accent/15 dark:text-accent dark:hover:bg-accent/20";

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatShortDateBr(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  if (!month || !day) return isoDate;
  return `${day}/${month}`;
}

function getPeriodChipLabel(dateFrom: string, dateTo: string): string {
  if (dateFrom && dateTo) {
    return `${formatShortDateBr(dateFrom)} – ${formatShortDateBr(dateTo)}`;
  }
  if (dateFrom) {
    return `De ${formatShortDateBr(dateFrom)}`;
  }
  if (dateTo) {
    return `Até ${formatShortDateBr(dateTo)}`;
  }
  return "Período";
}

export default function TransactionsPage() {
  const queryClient = useQueryClient();
  const hideValues = useHideValuesPreference();

  const { accounts } = useAccountsQuery();
  const { categories } = useCategoriesQuery();
  const [transactions, setTransactions] = useState<TransactionDto[]>([]);
  const [meta, setMeta] = useState<TransactionListMetaDto>({
    page: 1,
    pageSize: 50,
    total: 0,
    totalPages: 1,
    totalIncome: 0,
    totalExpense: 0,
    netResult: 0,
    pendingIncomeAmount: 0,
    pendingIncomeCount: 0,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilterValue>("ALL");
  const [accountFilter, setAccountFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOption, setSortOption] = useState<SortOptionValue>("date-desc");
  const [refreshTick, setRefreshTick] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogKind, setDialogKind] = useState<TransactionKind>("INCOME");
  const [selectedTransactionId, setSelectedTransactionId] = useState<
    string | null
  >(null);
  const [transactionToDelete, setTransactionToDelete] =
    useState<TransactionDto | null>(null);
  const [confirmingTransactionId, setConfirmingTransactionId] = useState<
    string | null
  >(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const [sortField, sortDirection] = useMemo<
    [TransactionSortField, TransactionSortDirection]
  >(() => {
    const [field, direction] = sortOption.split("-") as [
      TransactionSortField,
      TransactionSortDirection,
    ];
    return [field, direction];
  }, [sortOption]);

  const reloadTransactions = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
    void invalidateAfterTransactionMutation(queryClient);
  }, [queryClient]);

  useEffect(() => {
    let active = true;
    transactionsService
      .listTransactions({
        page: 1,
        pageSize: 50,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        accountId: accountFilter === "ALL" ? undefined : accountFilter,
        categoryId: categoryFilter === "ALL" ? undefined : categoryFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: debouncedSearchTerm || undefined,
        sortBy: sortField === "amount" ? "amount" : "transactionDate",
        sortOrder: sortDirection,
      })
      .then((response) => {
        if (!active) return;
        setTransactions(response.items);
        if (response.meta) {
          setMeta(response.meta);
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
  }, [
    statusFilter,
    typeFilter,
    accountFilter,
    categoryFilter,
    dateFrom,
    dateTo,
    debouncedSearchTerm,
    sortField,
    sortDirection,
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

  const selectedTransaction = useMemo(
    () =>
      selectedTransactionId
        ? (transactions.find((item) => item.id === selectedTransactionId) ??
          null)
        : null,
    [transactions, selectedTransactionId],
  );

  const selectedTransactionAccount = selectedTransaction
    ? (accountsById.get(selectedTransaction.accountId) ?? null)
    : null;

  const selectedTransactionDestinationAccount =
    selectedTransaction?.destinationAccountId
      ? (accountsById.get(selectedTransaction.destinationAccountId) ?? null)
      : null;

  const selectedTransactionCategory =
    selectedTransaction?.categoryId
      ? (categoriesById.get(selectedTransaction.categoryId) ?? null)
      : null;

  const statusItemsRecord = useMemo(
    () => ({
      ALL: "Todos os status",
      CONFIRMED: "Confirmada",
      PENDING: "Pendente",
    }),
    [],
  );

  const typeItemsRecord = useMemo<Record<TypeFilterValue, string>>(
    () => ({
      ALL: "Todos os tipos",
      INCOME: "Receitas",
      EXPENSE: "Despesas",
      TRANSFER: "Transferências",
    }),
    [],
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

  const categoryItemsRecord = useMemo<Record<string, string>>(
    () => ({
      ALL: "Todas as categorias",
      ...Object.fromEntries(
        categories.map((category) => [category.id, category.name]),
      ),
    }),
    [categories],
  );

  const filteredAndSortedTransactions = transactions;

  const metrics = useMemo(
    () => ({
      totalIncome: meta.totalIncome,
      totalExpense: meta.totalExpense,
      netResult: meta.netResult,
      pendingIncomeCount: meta.pendingIncomeCount,
      pendingIncomeAmount: meta.pendingIncomeAmount,
    }),
    [meta],
  );

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      statusFilter !== "ALL" ||
      typeFilter !== "ALL" ||
      accountFilter !== "ALL" ||
      categoryFilter !== "ALL" ||
      dateFrom ||
      dateTo,
  );

  const clearFilters = () => {
    setSearchTerm("");
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setAccountFilter("ALL");
    setCategoryFilter("ALL");
    setDateFrom("");
    setDateTo("");
  };

  const applyPeriodPreset = (preset: "today" | "7d" | "30d" | "month") => {
    const today = new Date();
    const end = formatLocalIsoDate(today);

    if (preset === "today") {
      setDateFrom(end);
      setDateTo(end);
      return;
    }

    if (preset === "month") {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      setDateFrom(formatLocalIsoDate(firstDay));
      setDateTo(end);
      return;
    }

    const daysBack = preset === "7d" ? 6 : 29;
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysBack);
    setDateFrom(formatLocalIsoDate(start));
    setDateTo(end);
  };

  const hasPeriodFilter = Boolean(dateFrom || dateTo);
  const periodChipLabel = getPeriodChipLabel(dateFrom, dateTo);
  const categoryChipLabel =
    categoryFilter === "ALL"
      ? "Categorias"
      : (categoryItemsRecord[categoryFilter] ?? "Categorias");
  const typeChipLabel =
    typeFilter === "ALL"
      ? "Tipo"
      : (typeItemsRecord[typeFilter] ?? "Tipo");
  const statusChipLabel =
    statusFilter === "ALL"
      ? "Status"
      : (statusItemsRecord[statusFilter] ?? "Status");
  const accountChipLabel =
    accountFilter === "ALL"
      ? "Conta"
      : (accountItemsRecord[accountFilter] ?? "Conta");

  const handleToggleSort = (field: TransactionSortField) => {
    if (sortField === field) {
      const nextDirection: TransactionSortDirection =
        sortDirection === "desc" ? "asc" : "desc";
      setSortOption(`${field}-${nextDirection}` as SortOptionValue);
      return;
    }

    setSortOption(`${field}-desc` as SortOptionValue);
  };

  const openTransactionDialog = (kind: TransactionKind) => {
    setDialogKind(kind);
    setDialogOpen(true);
  };

  const handleConfirmTransaction = async (tx: TransactionDto) => {
    if (confirmingTransactionId === tx.id) return;
    setConfirmingTransactionId(tx.id);
    try {
      await transactionsService.confirmTransaction(tx.id);
      const label =
        tx.type === "TRANSFER"
          ? "Transferência"
          : tx.type === "INCOME"
            ? "Receita"
            : "Despesa";
      toast.success(`${label} "${tx.description}" confirmada.`);
      reloadTransactions();
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível confirmar a transação.",
      );
    } finally {
      setConfirmingTransactionId((current) => (current === tx.id ? null : current));
    }
  };

  const handleRequestDeleteTransaction = (tx: TransactionDto) => {
    setTransactionToDelete(tx);
  };

  return (
    <section
      aria-label="Transações financeiras"
      className="mx-auto w-full max-w-[1440px] space-y-6"
    >
        {/* Cabeçalho consolidado com ações de lançamento e métricas */}
        <Card size="sm">
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Movimentações financeiras
                  </span>
                  <Badge variant="outline">
                    {filteredAndSortedTransactions.length}{" "}
                    {filteredAndSortedTransactions.length === 1
                      ? "registro"
                      : "registros"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    Transações
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
                <Button
                  type="button"
                  onClick={() => openTransactionDialog("INCOME")}
                  className="w-full bg-emerald-600 text-white hover:bg-emerald-600/90 sm:w-auto dark:bg-emerald-500 dark:hover:bg-emerald-500/90"
                >
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                  Lançar receita
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openTransactionDialog("EXPENSE")}
                  className="w-full border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 sm:w-auto dark:text-rose-300"
                >
                  <ArrowDownLeft className="size-4" aria-hidden="true" />
                  Lançar despesa
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openTransactionDialog("TRANSFER")}
                  className="w-full border-[#015363]/35 bg-teal-500/10 text-[#015363] hover:bg-teal-500/20 min-[380px]:col-span-2 sm:w-auto dark:border-[#00C7C4]/35 dark:text-[#00C7C4]"
                >
                  <ArrowLeftRight className="size-4" aria-hidden="true" />
                  Transferência
                </Button>
              </div>
            </div>

            {/* Faixa padronizada de métricas */}
            <div className="@container">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 @[760px]:grid-cols-4">
                <AccountMetricCard
                  label="Entradas"
                  value={metrics.totalIncome}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone="positive"
                />
                <AccountMetricCard
                  label="Saídas"
                  value={metrics.totalExpense}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone="negative"
                />
                <AccountMetricCard
                  label="Resultado"
                  value={metrics.netResult}
                  valueFormat="currency"
                  hideValue={hideValues}
                  tone={metrics.netResult >= 0 ? "positive" : "negative"}
                />
                <AccountMetricCard
                  label="Receitas pendentes"
                  value={metrics.pendingIncomeAmount}
                  valueFormat="currency"
                  hideValue={hideValues}
                  secondaryNumber={
                    metrics.pendingIncomeCount > 0
                      ? {
                          value: metrics.pendingIncomeCount,
                          format: "integer",
                          prefix: "(",
                          suffix: ")",
                        }
                      : undefined
                  }
                  tone={metrics.pendingIncomeCount > 0 ? "warning" : "neutral"}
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
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Pesquisar descrição ou nota..."
                aria-label="Pesquisar por descrição ou observação"
                className={cn(
                  "rounded-full pl-10",
                  searchTerm.length > 0 && "pr-9",
                )}
              />
              {searchTerm.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Faixa horizontal de filtros e ordenação lado a lado */}
            <div
              role="group"
              aria-label="Filtros e ordenação de transações"
              className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden"
            >
              {/* Ordenar */}
              <Select
                value={sortOption}
                items={SORT_OPTIONS}
                onValueChange={(value) => {
                  if (
                    value === "date-desc" ||
                    value === "date-asc" ||
                    value === "amount-desc" ||
                    value === "amount-asc"
                  ) {
                    setSortOption(value);
                  }
                }}
              >
                <SelectTrigger
                  aria-label="Ordenar transações"
                  className={cn(
                    FILTER_CHIP_BASE_CLASS,
                    sortOption !== "date-desc"
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="max-w-[130px] truncate">
                    {SORT_CHIP_LABELS[sortOption]}
                  </span>
                </SelectTrigger>
                <SelectContent className="min-w-48">
                  <SelectItem value="date-desc">Data (mais recente)</SelectItem>
                  <SelectItem value="date-asc">Data (mais antiga)</SelectItem>
                  <SelectItem value="amount-desc">
                    Valor (maior primeiro)
                  </SelectItem>
                  <SelectItem value="amount-asc">
                    Valor (menor primeiro)
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Período (data inicial e final no popover) */}
              <Popover.Root>
                <Popover.Trigger
                  aria-label="Filtrar por período"
                  className={cn(
                    "inline-flex cursor-pointer items-center justify-between outline-none",
                    "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
                    FILTER_CHIP_BASE_CLASS,
                    hasPeriodFilter
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="max-w-[140px] truncate">
                    {periodChipLabel}
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 [[data-popup-open]_&]:rotate-180"
                    aria-hidden="true"
                  />
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner
                    sideOffset={6}
                    align="start"
                    className="z-50"
                  >
                    <Popover.Popup
                      className={cn(
                        "w-[min(20rem,calc(100vw-2rem))] space-y-3.5 rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl outline-none",
                        "transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none",
                        "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
                        "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Calendar
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span>Período das transações</span>
                        </div>
                        {hasPeriodFilter ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDateFrom("");
                              setDateTo("");
                            }}
                            className="cursor-pointer text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                          >
                            Limpar
                          </button>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ["today", "Hoje"],
                            ["7d", "7 dias"],
                            ["30d", "30 dias"],
                            ["month", "Este mês"],
                          ] as const
                        ).map(([presetKey, label]) => (
                          <button
                            key={presetKey}
                            type="button"
                            onClick={() => applyPeriodPreset(presetKey)}
                            className="cursor-pointer rounded-full border border-border/80 bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 gap-3">
                        <div className="min-w-0 space-y-1">
                          <Label
                            htmlFor="tx-filter-date-from"
                            className="text-xs text-muted-foreground"
                          >
                            Data inicial
                          </Label>
                          <Input
                            id="tx-filter-date-from"
                            type="date"
                            value={dateFrom}
                            onChange={(event) =>
                              setDateFrom(event.target.value)
                            }
                            aria-label="Data inicial"
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <Label
                            htmlFor="tx-filter-date-to"
                            className="text-xs text-muted-foreground"
                          >
                            Data final
                          </Label>
                          <Input
                            id="tx-filter-date-to"
                            type="date"
                            value={dateTo}
                            onChange={(event) => setDateTo(event.target.value)}
                            aria-label="Data final"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end pt-0.5">
                        <Popover.Close
                          render={
                            <Button type="button" size="xs">
                              Aplicar
                            </Button>
                          }
                        />
                      </div>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>

              {/* Categorias */}
              <Select
                value={categoryFilter}
                items={categoryItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setCategoryFilter(value);
                  }
                }}
              >
                <SelectTrigger
                  aria-label="Filtrar por categoria"
                  className={cn(
                    FILTER_CHIP_BASE_CLASS,
                    categoryFilter !== "ALL"
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="max-w-[130px] truncate">
                    {categoryChipLabel}
                  </span>
                </SelectTrigger>
                <SelectContent className="min-w-48">
                  <SelectItem value="ALL">Todas as categorias</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Tipo */}
              <Select
                value={typeFilter}
                items={typeItemsRecord}
                onValueChange={(value) => {
                  if (
                    value === "ALL" ||
                    value === "INCOME" ||
                    value === "EXPENSE" ||
                    value === "TRANSFER"
                  ) {
                    setTypeFilter(value);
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
                  <span className="max-w-[120px] truncate">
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
                items={statusItemsRecord}
                onValueChange={(value) => {
                  if (
                    value === "ALL" ||
                    value === "CONFIRMED" ||
                    value === "PENDING"
                  ) {
                    setStatusFilter(value);
                  }
                }}
              >
                <SelectTrigger
                  aria-label="Filtrar por status"
                  className={cn(
                    FILTER_CHIP_BASE_CLASS,
                    statusFilter !== "ALL"
                      ? FILTER_CHIP_ACTIVE_CLASS
                      : FILTER_CHIP_IDLE_CLASS,
                  )}
                >
                  <span className="max-w-[110px] truncate">
                    {statusChipLabel}
                  </span>
                </SelectTrigger>
                <SelectContent className="min-w-40">
                  <SelectItem value="ALL">Todos os status</SelectItem>
                  <SelectItem value="CONFIRMED">Confirmada</SelectItem>
                  <SelectItem value="PENDING">Pendente</SelectItem>
                </SelectContent>
              </Select>

              {/* Conta */}
              <Select
                value={accountFilter}
                items={accountItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setAccountFilter(value);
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
                  <span className="max-w-[130px] truncate">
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
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>
                  Exibindo{" "}
                  <strong className="font-semibold text-foreground">
                    {filteredAndSortedTransactions.length}
                  </strong>{" "}
                  de{" "}
                  <strong className="font-semibold text-foreground">
                    {meta.total}
                  </strong>{" "}
                  transações
                </span>
              </div>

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

        {/* Tabela de transações */}
        <TransactionsTable
          transactions={filteredAndSortedTransactions}
          accountsById={accountsById}
          categoriesById={categoriesById}
          hideValues={hideValues}
          sortField={sortField}
          sortDirection={sortDirection}
          hasActiveFilters={hasActiveFilters}
          onToggleSort={handleToggleSort}
          onSelectTransaction={(tx) => setSelectedTransactionId(tx.id)}
          confirmingTransactionId={confirmingTransactionId}
          onConfirmTransaction={handleConfirmTransaction}
          onDeleteTransaction={handleRequestDeleteTransaction}
          onClearFilters={clearFilters}
        />

        {/* Modal de lançamento de receita / despesa */}
        <TransactionFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          defaultKind={dialogKind}
          accounts={accounts}
          categories={categories}
          onSaved={reloadTransactions}
        />

        {/* Modal de detalhes da transação */}
        <TransactionDetailDialog
          transaction={selectedTransaction}
          account={selectedTransactionAccount}
          destinationAccount={selectedTransactionDestinationAccount}
          category={selectedTransactionCategory}
          hideValues={hideValues}
          open={Boolean(selectedTransaction)}
          isConfirming={Boolean(
            selectedTransaction && confirmingTransactionId === selectedTransaction.id,
          )}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedTransactionId(null);
            }
          }}
          onConfirmTransaction={handleConfirmTransaction}
          onDeleteTransaction={handleRequestDeleteTransaction}
        />

        {/* Modal de exclusão com checagem de impacto em metas e grupos */}
        <TransactionDeleteDialog
          transaction={transactionToDelete}
          hideValues={hideValues}
          onOpenChange={(open) => {
            if (!open) {
              setTransactionToDelete(null);
            }
          }}
          onDeleted={reloadTransactions}
        />
    </section>
  );
}
