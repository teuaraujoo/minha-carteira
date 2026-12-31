"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Eye,
  EyeOff,
  LayoutGrid,
  Layers,
  Plus,
  Wallet,
} from "lucide-react";

import { AccountFormDialog } from "@/components/accounts/account-form-dialog";
import { AccountPreviewPanel } from "@/components/accounts/account-preview-panel";
import { AccountWalletStack } from "@/components/accounts/account-wallet-stack";
import { AnimatedMetricNumber } from "@/components/ui/animated-metric-number";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  invalidateAccountsAndDashboard,
  useAccountsQuery,
  useCategoriesQuery,
} from "@/hooks/use-app-queries";
import {
  toggleHideValuesPreference,
  useHideValuesPreference,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import {
  accountsService,
  type AccountDetailMetricsDto,
  type AccountDto,
} from "@/services/accounts.service";
import { ApiClientError } from "@/services/api-client";
import {
  transactionsService,
  type TransactionDto,
} from "@/services/transactions.service";

type StatusFilter = "ACTIVE" | "INACTIVE" | "ALL";
type ViewMode = "stack" | "grid";

export default function AccountsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const hideValues = useHideValuesPreference();

  const {
    accounts,
    isLoading: loadingAccounts,
    error: accountsError,
  } = useAccountsQuery();
  const { categories } = useCategoriesQuery();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ACTIVE");
  const [viewMode, setViewMode] = useState<ViewMode>("stack");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedMetrics, setSelectedMetrics] =
    useState<AccountDetailMetricsDto | null>(null);
  const [selectedTransactions, setSelectedTransactions] = useState<
    TransactionDto[]
  >([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [accountToEdit, setAccountToEdit] = useState<AccountDto | null>(null);

  const reloadAccounts = useCallback(() => {
    void invalidateAccountsAndDashboard(queryClient);
  }, [queryClient]);

  useEffect(() => {
    if (accountsError instanceof ApiClientError && accountsError.status !== 401) {
      toast.error(accountsError.message);
    }
  }, [accountsError]);

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const activeAccounts = accounts.filter((item) => item.status === "ACTIVE");
  const inactiveAccounts = accounts.filter((item) => item.status === "INACTIVE");

  const activeNonInvestmentAccounts = activeAccounts.filter(
    (item) => item.type !== "INVESTMENT",
  );
  const activeInvestmentAccounts = activeAccounts.filter(
    (item) => item.type === "INVESTMENT",
  );

  const consolidatedActiveBalance = activeNonInvestmentAccounts.reduce(
    (sum, item) => sum + item.currentBalance,
    0,
  );
  const investmentActiveBalance = activeInvestmentAccounts.reduce(
    (sum, item) => sum + item.currentBalance,
    0,
  );

  const filteredAccounts = accounts.filter((item) => {
    if (statusFilter === "ALL") return true;
    return item.status === statusFilter;
  });

  const selectedAccount =
    filteredAccounts.find((item) => item.id === selectedId) ??
    filteredAccounts[0] ??
    null;

  const activeSelectedAccountId = selectedAccount?.id ?? null;

  useEffect(() => {
    if (!activeSelectedAccountId) {
      return;
    }

    let cancelled = false;
    Promise.all([
      accountsService.getAccountById(activeSelectedAccountId),
      transactionsService.listTransactions({
        accountId: activeSelectedAccountId,
        pageSize: 5,
        sortBy: "transactionDate",
        sortOrder: "desc",
      }),
    ])
      .then(([detail, txResult]) => {
        if (cancelled) return;
        setSelectedMetrics(detail.metrics);
        setSelectedTransactions(txResult.items);
      })
      .catch(() => {
        if (cancelled) return;
        setSelectedMetrics(null);
        setSelectedTransactions([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSelectedAccountId]);

  const effectiveMetrics = activeSelectedAccountId ? selectedMetrics : null;
  const effectiveTransactions = activeSelectedAccountId ? selectedTransactions : [];

  const openCreateDialog = () => {
    setAccountToEdit(null);
    setDialogOpen(true);
  };

  const openEditDialog = (account: AccountDto) => {
    setAccountToEdit(account);
    setDialogOpen(true);
  };

  return (
    <>
      <section aria-label="Contas financeiras" className="mx-auto w-full max-w-[1440px] space-y-6">
        {/* Cabeçalho consolidado com saldo consolidado, saldo em investimentos, filtros e ações */}
        <Card size="sm">
          <CardContent className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Saldo consolidado
                  </span>
                  <Badge variant="outline">
                    {activeNonInvestmentAccounts.length}{" "}
                    {activeNonInvestmentAccounts.length === 1 ? "ativa" : "ativas"}
                  </Badge>
                  {inactiveAccounts.length > 0 ? (
                    <Badge variant="muted">
                      {inactiveAccounts.length}{" "}
                      {inactiveAccounts.length === 1 ? "inativa" : "inativas"}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h2
                    className={cn(
                      "text-2xl font-bold tracking-tight tabular-nums sm:text-3xl",
                      consolidatedActiveBalance < 0
                        ? "text-destructive"
                        : "text-foreground",
                    )}
                  >
                    <AnimatedMetricNumber
                      value={consolidatedActiveBalance}
                      format="currency"
                      hidden={hideValues}
                    />
                  </h2>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={toggleHideValuesPreference}
                    aria-label={hideValues ? "Exibir saldos" : "Ocultar saldos"}
                    title={hideValues ? "Exibir saldos" : "Ocultar saldos"}
                  >
                    {hideValues ? (
                      <Eye className="size-4" aria-hidden="true" />
                    ) : (
                      <EyeOff className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="space-y-1 border-t border-border/70 pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Saldo em investimentos
                  </span>
                  <Badge variant="outline">
                    {activeInvestmentAccounts.length}{" "}
                    {activeInvestmentAccounts.length === 1 ? "ativa" : "ativas"}
                  </Badge>
                </div>

                <p
                  className={cn(
                    "text-2xl font-bold tracking-tight tabular-nums sm:text-3xl",
                    investmentActiveBalance < 0
                      ? "text-destructive"
                      : "text-foreground",
                  )}
                >
                  <AnimatedMetricNumber
                    value={investmentActiveBalance}
                    format="currency"
                    hidden={hideValues}
                  />
                </p>
              </div>
            </div>

            <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              {/* Filtro de status */}
              <div
                role="group"
                aria-label="Filtrar contas por status"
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

              {/* Alternador de visualização Pilha / Grade */}
              <div
                role="group"
                aria-label="Modo de visualização"
                className="inline-flex w-full items-center rounded-full border border-border bg-muted/60 p-1 sm:w-auto"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("stack")}
                  aria-pressed={viewMode === "stack"}
                  className={cn(
                    "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:flex-initial sm:py-1",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    viewMode === "stack"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Layers className="size-3.5" aria-hidden="true" />
                  Pilha
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-pressed={viewMode === "grid"}
                  className={cn(
                    "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:flex-initial sm:py-1",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    viewMode === "grid"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <LayoutGrid className="size-3.5" aria-hidden="true" />
                  Grade
                </button>
              </div>

              <Button
                type="button"
                onClick={openCreateDialog}
                className="w-full sm:w-auto"
              >
                <Plus className="size-4" aria-hidden="true" />
                Nova conta
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Área principal: Pilha/Grade + Prévia da conta */}
        {loadingAccounts ? (
          <Card>
            <CardContent className="py-14 text-center text-sm text-muted-foreground">
              Carregando contas financeiras...
            </CardContent>
          </Card>
        ) : filteredAccounts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Wallet className="size-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">
                Nenhuma conta encontrada neste filtro
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {statusFilter === "INACTIVE"
                  ? "Você não possui contas desativadas no momento."
                  : "Cadastre sua primeira conta corrente, digital, poupança ou carteira para começar."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {statusFilter !== "ALL" ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStatusFilter("ALL")}
                  >
                    Ver todas as contas
                  </Button>
                ) : null}
                <Button type="button" onClick={openCreateDialog}>
                  <Plus className="size-4" aria-hidden="true" />
                  Nova conta
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : viewMode === "stack" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(360px,440px)_minmax(0,1fr)] lg:items-start">
            <div className="min-w-0 space-y-3">
              <AccountWalletStack
                accounts={filteredAccounts}
                selectedAccountId={selectedAccount?.id ?? null}
                hideValues={hideValues}
                viewMode="stack"
                onSelectAccount={setSelectedId}
                onOpenAccountDetails={(accountId) =>
                  router.push(`/accounts/${accountId}`)
                }
                onAddAccount={openCreateDialog}
              />
              <p className="text-xs text-muted-foreground lg:hidden">
                Toque no cartão em destaque para abrir a página completa da conta.
              </p>
            </div>

            {selectedAccount ? (
              <div className="min-w-0">
                <AccountPreviewPanel
                  account={selectedAccount}
                  metrics={effectiveMetrics}
                  transactions={effectiveTransactions}
                  categoriesById={categoriesById}
                  hideValues={hideValues}
                  onEdit={openEditDialog}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(400px,0.95fr)] xl:items-start 2xl:grid-cols-[minmax(0,1.45fr)_minmax(440px,1fr)]">
            <div className="min-w-0">
              <AccountWalletStack
                accounts={filteredAccounts}
                selectedAccountId={selectedAccount?.id ?? null}
                hideValues={hideValues}
                viewMode="grid"
                onSelectAccount={setSelectedId}
                onOpenAccountDetails={(accountId) =>
                  router.push(`/accounts/${accountId}`)
                }
                onAddAccount={openCreateDialog}
              />
            </div>

            {selectedAccount ? (
              <AccountPreviewPanel
                account={selectedAccount}
                metrics={effectiveMetrics}
                transactions={effectiveTransactions}
                categoriesById={categoriesById}
                hideValues={hideValues}
                onEdit={openEditDialog}
              />
            ) : null}
          </div>
        )}
      </section>

      <AccountFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        accountToEdit={accountToEdit}
        onSaved={(savedAccount) => {
          setSelectedId(savedAccount.id);
          if (statusFilter === "INACTIVE" && savedAccount.status === "ACTIVE") {
            setStatusFilter("ACTIVE");
          }
          reloadAccounts();
        }}
      />
    </>
  );
}
