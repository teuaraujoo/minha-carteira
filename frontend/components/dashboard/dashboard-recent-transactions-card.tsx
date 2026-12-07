"use client";

import Link from "next/link";
import { ArrowLeftRight, ArrowRight } from "lucide-react";

import {
  TRANSACTION_STATUS_META,
  formatTransactionDate,
} from "@/components/transactions/transaction-catalog";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDisplayCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { DashboardRecentTransactionItemDto } from "@/services/dashboard.service";

interface DashboardRecentTransactionsCardProps {
  transactions: DashboardRecentTransactionItemDto[];
  hideValues: boolean;
}

export function DashboardRecentTransactionsCard({
  transactions,
  hideValues,
}: DashboardRecentTransactionsCardProps) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle>
            <h3>Últimas Movimentações</h3>
          </CardTitle>
          <CardDescription>
            Lançamentos mais recentes registrados na sua carteira.
          </CardDescription>
        </div>
        <CardAction>
          <Link
            href="/transactions"
            className={cn(
              buttonVariants({ variant: "ghost", size: "xs" }),
              "gap-1 text-primary",
            )}
          >
            Ver todas
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {transactions.length === 0 ? (
          <div className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 p-6 text-center">
            <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <ArrowLeftRight className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">
              Nenhuma movimentação registrada
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Registre receitas ou despesas na tela de transações para acompanhar
              seu histórico recente.
            </p>
            <Link
              href="/transactions"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "mt-4",
              )}
            >
              Ir para transações
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {transactions.map((item) => {
              const statusMeta = TRANSACTION_STATUS_META[item.status];
              const isIncome = item.type === "INCOME";

              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 @[560px]:flex-row @[560px]:items-center @[560px]:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor: item.categoryColor ?? "#94A3B8",
                        }}
                        aria-hidden="true"
                      />
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.description}
                      </p>
                      <Badge variant={statusMeta.badgeVariant}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <p className="truncate pl-4 text-xs text-muted-foreground">
                      {formatTransactionDate(item.transactionDate)} ·{" "}
                      {item.accountName} ·{" "}
                      {item.categoryName ?? "Sem categoria"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 pl-4 text-sm font-semibold tabular-nums @[560px]:pl-0",
                      isIncome
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400",
                    )}
                  >
                    {isIncome ? "+" : "-"}{" "}
                    {formatDisplayCurrency(item.amount, hideValues)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
