"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  invalidateAfterTransactionMutation,
  useAccountsQuery,
  useCategoriesQuery,
} from "@/hooks/use-app-queries";
import {
  toggleHideValuesPreference,
  useHideValuesPreference,
} from "@/lib/formatters";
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

  const accountItemsRecord = useMemo(
    () => ({
      ALL: "Todas as contas",
      ...Object.fromEntries(
        accounts.map((account) => [account.id, account.name]),
      ),
    }),
    [accounts],
  );

  const categoryItemsRecord = useMemo(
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
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={toggleHideValuesPreference}
                    aria-label={hideValues ? "Exibir valores" : "Ocultar valores"}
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
              <div className="grid grid-cols-1 gap-3 @[360px]:grid-cols-2 @[760px]:grid-cols-4">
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

        {/* Barra de filtros e ordenação */}
        <Card size="sm">
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Busca por descrição ou observação */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Buscar descrição ou nota..."
                  aria-label="Buscar por descrição ou observação"
                  className="pl-9"
                />
              </div>

              {/* Filtro por tipo */}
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

              {/* Filtro por status */}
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
                <SelectTrigger aria-label="Filtrar por status">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos os status</SelectItem>
                  <SelectItem value="CONFIRMED">Confirmada</SelectItem>
                  <SelectItem value="PENDING">Pendente</SelectItem>
                </SelectContent>
              </Select>

              {/* Filtro por conta */}
              <Select
                value={accountFilter}
                items={accountItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setAccountFilter(value);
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

              {/* Filtro por categoria */}
              <Select
                value={categoryFilter}
                items={categoryItemsRecord}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setCategoryFilter(value);
                  }
                }}
              >
                <SelectTrigger aria-label="Filtrar por categoria">
                  <SelectValue placeholder="Categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todas as categorias</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Filtros por data inicial e final empilhados no mobile e integrados ao grid em telas maiores */}
              <div className="grid grid-cols-1 gap-2 sm:contents">
                <div className="min-w-0">
                  <span className="mb-1 block text-[11px] font-medium text-muted-foreground sm:hidden">
                    Data inicial
                  </span>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(event) => setDateFrom(event.target.value)}
                    aria-label="Data inicial"
                    title="Data inicial"
                    className="px-2.5 sm:px-3"
                  />
                </div>

                <div className="min-w-0">
                  <span className="mb-1 block text-[11px] font-medium text-muted-foreground sm:hidden">
                    Data final
                  </span>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                    aria-label="Data final"
                    title="Data final"
                    className="px-2.5 sm:px-3"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col items-stretch justify-between gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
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

              {/* Limpar filtros e ordenação por data ou valor */}
              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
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

                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">
                    Ordenar por
                  </span>
                  <div className="w-full sm:w-52">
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
                    <SelectTrigger aria-label="Ordenar transações" className="h-9">
                      <SelectValue placeholder="Ordenar por" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="date-desc">
                        Data (mais recente)
                      </SelectItem>
                      <SelectItem value="date-asc">
                        Data (mais antiga)
                      </SelectItem>
                      <SelectItem value="amount-desc">
                        Valor (maior primeiro)
                      </SelectItem>
                      <SelectItem value="amount-asc">
                        Valor (menor primeiro)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  </div>
                </div>
              </div>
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
