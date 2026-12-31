"use client";

import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Clock3,
  ExternalLink,
  Pencil,
  Plus,
  ReceiptText,
} from "lucide-react";

import {
  ACCOUNT_TYPE_MAP,
  formatDisplayCurrency,
  resolveAccountBrand,
  resolveCategoryIcon,
} from "@/components/accounts/account-catalog";
import { AccountMetricCard } from "@/components/accounts/account-metric-card";
import { Badge } from "@/components/ui/badge";
import { RecurringOriginBadge } from "@/components/transactions/recurring-origin-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type {
  AccountDetailMetricsDto,
  AccountDto,
} from "@/services/accounts.service";
import type { CategoryDto } from "@/services/categories.service";
import type { TransactionDto } from "@/services/transactions.service";

interface AccountPreviewPanelProps {
  account: AccountDto;
  metrics?: AccountDetailMetricsDto | null;
  transactions: TransactionDto[];
  categoriesById: Map<string, CategoryDto>;
  hideValues: boolean;
  onEdit: (account: AccountDto) => void;
}

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
});

function formatTransactionDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return dateFormatter.format(parsed);
}

export function AccountPreviewPanel({
  account,
  metrics,
  transactions,
  categoriesById,
  hideValues,
  onEdit,
}: AccountPreviewPanelProps) {
  const typeMeta = ACCOUNT_TYPE_MAP[account.type];
  const brandMeta = resolveAccountBrand(account.brand);
  const latestTransactions = transactions.slice(0, 4);
  const monthlyIncome = metrics?.income ?? 0;
  const monthlyExpense = metrics?.expense ?? 0;
  const monthlyResult = metrics?.netResult ?? 0;

  return (
    <Card className="h-full justify-between">
      <div>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="truncate text-lg">{account.name}</CardTitle>
                <Badge variant={account.status === "ACTIVE" ? "success" : "warning"}>
                  {account.status === "ACTIVE" ? "Ativa" : "Inativa"}
                </Badge>
              </div>
              <CardDescription className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                <span>{typeMeta.label}</span>
                {account.institution ? (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>{account.institution}</span>
                  </>
                ) : null}
                {brandMeta ? (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>Bandeira {brandMeta.label}</span>
                  </>
                ) : null}
              </CardDescription>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => onEdit(account)}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Editar
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {/* Resumo rápido de saldo e fluxo mensal com métricas padronizadas */}
          <div className="@container">
            <div className="grid grid-cols-1 gap-3 @[300px]:grid-cols-2 @[660px]:grid-cols-4">
              <AccountMetricCard
                label="Saldo atual"
                value={account.currentBalance}
                valueFormat="currency"
                hideValue={hideValues}
                tone="neutral"
              />
              <AccountMetricCard
                label="Entradas do mês"
                value={monthlyIncome}
                valueFormat="currency"
                hideValue={hideValues}
                tone="positive"
              />
              <AccountMetricCard
                label="Saídas do mês"
                value={monthlyExpense}
                valueFormat="currency"
                hideValue={hideValues}
                tone="negative"
              />
              <AccountMetricCard
                label="Resultado do mês"
                value={monthlyResult}
                valueFormat="currency"
                hideValue={hideValues}
                tone={monthlyResult >= 0 ? "positive" : "negative"}
              />
            </div>
          </div>

          {/* Prévia das últimas movimentações */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Últimas movimentações
              </h3>
              <span className="text-xs text-muted-foreground">
                {account.transactionsCount}{" "}
                {account.transactionsCount === 1 ? "lançamento" : "lançamentos"}
              </span>
            </div>

            {latestTransactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 px-4 py-7 text-center">
                <ReceiptText
                  className="size-7 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-medium text-foreground">
                  Nenhuma movimentação registrada
                </p>
                <p className="mt-0.5 max-w-xs text-xs text-muted-foreground">
                  Lance uma receita ou despesa nesta conta para acompanhar entradas, saídas e evolução mensal.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/70 rounded-xl border border-border/80 bg-background/50">
                {latestTransactions.map((tx) => {
                  const isIncome = tx.type === "INCOME";
                  const isTransfer = tx.type === "TRANSFER";
                  const isIncomingTransfer =
                    isTransfer && tx.destinationAccountId === account.id;
                  const category = tx.categoryId
                    ? categoriesById.get(tx.categoryId)
                    : undefined;
                  const categoryName = category?.name ?? "Sem categoria";
                  const categoryColor = category?.color ?? "#64748B";
                  const CategoryIcon = resolveCategoryIcon(categoryName);
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg",
                            isTransfer
                              ? "bg-teal-500/12 text-[#015363] dark:text-[#00C7C4]"
                              : isIncome
                                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                : "bg-rose-500/12 text-rose-600 dark:text-rose-400",
                          )}
                        >
                          {isTransfer ? (
                            <ArrowLeftRight className="size-4" aria-hidden="true" />
                          ) : isIncome ? (
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                          ) : (
                            <ArrowDownLeft className="size-4" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-foreground">
                              {tx.description}
                            </p>
                            {tx.status === "PENDING" ? (
                              <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                <Clock3 className="size-2.5" aria-hidden="true" />
                                Pendente
                              </Badge>
                            ) : null}
                            <RecurringOriginBadge
                              compact
                              recurringTransactionId={tx.recurringTransactionId}
                              recurrenceOccurrenceDate={tx.recurrenceOccurrenceDate}
                            />
                          </div>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              className="inline-flex size-4 shrink-0 items-center justify-center rounded-md text-white"
                              style={{ backgroundColor: categoryColor }}
                            >
                              <CategoryIcon className="size-2.5" aria-hidden="true" />
                            </span>
                            <span className="truncate">
                              {categoryName} • {formatTransactionDate(tx.transactionDate)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "shrink-0 text-sm font-semibold tabular-nums",
                          isTransfer
                            ? "text-[#015363] dark:text-[#00C7C4]"
                            : isIncome
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-foreground",
                        )}
                      >
                        {isIncome || isIncomingTransfer ? "+ " : "- "}
                        {formatDisplayCurrency(tx.amount, hideValues)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </CardContent>
      </div>

      <CardFooter className="flex flex-col items-stretch gap-2.5 border-t border-border/70 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <Link
          href={`/transactions?accountId=${account.id}`}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "w-full justify-center sm:w-auto",
          )}
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Nova movimentação
        </Link>

        <Link
          href={`/accounts/${account.id}`}
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "w-full justify-center sm:w-auto",
          )}
        >
          Ver detalhes completos
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </Link>
      </CardFooter>
    </Card>
  );
}
