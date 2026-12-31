"use client";

import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Clock3,
} from "lucide-react";

import { resolveCategoryIcon } from "@/components/accounts/account-catalog";
import { RecurringOriginBadge } from "@/components/transactions/recurring-origin-badge";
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

const shortDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
});

function formatShortTransactionDate(isoDate: string): string {
  const datePart = isoDate.slice(0, 10);
  const parsed = new Date(`${datePart}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return shortDateFormatter.format(parsed);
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
          <ul className="divide-y divide-border/70 rounded-xl border border-border/80 bg-background/50">
            {transactions.map((item) => {
              const isIncome = item.type === "INCOME";
              const isTransfer = item.type === "TRANSFER";
              const categoryName = item.categoryName ?? "Sem categoria";
              const categoryColor = item.categoryColor ?? "#64748B";
              const CategoryIcon = resolveCategoryIcon(categoryName);
              const accountTrail =
                isTransfer && item.destinationAccountName
                  ? `${item.accountName} → ${item.destinationAccountName}`
                  : item.accountName;

              return (
                <li
                  key={item.id}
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
                          {item.description}
                        </p>
                        {item.status === "PENDING" ? (
                          <Badge
                            variant="warning"
                            className="shrink-0 px-1.5 py-0 text-[10px]"
                          >
                            <Clock3 className="size-2.5" aria-hidden="true" />
                            Pendente
                          </Badge>
                        ) : null}
                        <RecurringOriginBadge
                          compact
                          recurringTransactionId={item.recurringTransactionId}
                          recurrenceOccurrenceDate={item.recurrenceOccurrenceDate}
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
                          {categoryName} • {accountTrail} •{" "}
                          {formatShortTransactionDate(item.transactionDate)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      "shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums",
                      isTransfer
                        ? "text-[#015363] dark:text-[#00C7C4]"
                        : isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-foreground",
                    )}
                  >
                    {isTransfer ? "" : isIncome ? "+ " : "- "}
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
