"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

import { PENDING_DUE_STATE_META } from "@/components/dashboard/dashboard-catalog";
import { RecurringOriginBadge } from "@/components/transactions/recurring-origin-badge";
import { formatTransactionDate } from "@/components/transactions/transaction-catalog";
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
import type { DashboardPendingBlockDto } from "@/services/dashboard.service";

interface DashboardPendingCardProps {
  pending: DashboardPendingBlockDto;
  hideValues: boolean;
}

export function DashboardPendingCard({
  pending,
  hideValues,
}: DashboardPendingCardProps) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle>
            <h3>Compromissos Pendentes</h3>
          </CardTitle>
          <CardDescription>
            Lançamentos previstos em aberto, independentemente do mês selecionado.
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
            Ver pendências
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {pending.totalCount === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 p-6 text-center">
            <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">
              Nenhum compromisso pendente
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Todas as receitas e despesas previstas estão em dia no momento.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-muted-foreground">
                  A receber:{" "}
                  <strong className="font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                    {formatDisplayCurrency(pending.totalPendingIncome, hideValues)}
                  </strong>
                </span>
                <span className="text-muted-foreground">
                  A pagar:{" "}
                  <strong className="font-semibold text-rose-600 tabular-nums dark:text-rose-400">
                    {formatDisplayCurrency(pending.totalPendingExpense, hideValues)}
                  </strong>
                </span>
              </div>
              {pending.overdueCount > 0 ? (
                <Badge variant="destructive">
                  {pending.overdueCount}{" "}
                  {pending.overdueCount === 1 ? "atrasada" : "atrasadas"}
                </Badge>
              ) : null}
            </div>

            <ul className="divide-y divide-border/70">
              {pending.items.map((item) => {
                const dueMeta = PENDING_DUE_STATE_META[item.dueState];
                const isIncome = item.type === "INCOME";
                const isTransfer = item.type === "TRANSFER";
                const accountTrail =
                  isTransfer && item.destinationAccountName
                    ? `${item.accountName} → ${item.destinationAccountName}`
                    : item.accountName;

                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-foreground">
                          {item.description}
                        </p>
                        {isTransfer ? (
                          <Badge
                            variant="outline"
                            className="border-[#015363]/30 bg-teal-500/10 text-[#015363] dark:border-[#00C7C4]/30 dark:text-[#00C7C4]"
                          >
                            Transferência
                          </Badge>
                        ) : null}
                        <Badge variant={dueMeta.badgeVariant}>
                          {dueMeta.label}
                        </Badge>
                        <RecurringOriginBadge
                          compact
                          recurringTransactionId={item.recurringTransactionId}
                          recurrenceOccurrenceDate={item.recurrenceOccurrenceDate}
                        />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatTransactionDate(item.transactionDate)} ·{" "}
                        {accountTrail} ·{" "}
                        {item.categoryName ?? "Sem categoria"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-semibold tabular-nums",
                        isTransfer
                          ? "text-[#015363] dark:text-[#00C7C4]"
                          : isIncome
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400",
                      )}
                    >
                      {isTransfer ? "" : isIncome ? "+ " : "- "}
                      {formatDisplayCurrency(item.amount, hideValues)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
