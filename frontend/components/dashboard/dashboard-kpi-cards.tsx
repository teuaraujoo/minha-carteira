"use client";

import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  LineChart,
  Minus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

import { formatPercentageChange } from "@/components/dashboard/dashboard-catalog";
import { AnimatedMetricNumber } from "@/components/ui/animated-metric-number";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DashboardSummaryDto } from "@/services/dashboard.service";

interface DashboardKpiCardsProps {
  summary: DashboardSummaryDto;
  hideValues: boolean;
}

const INTERACTIVE_CARD_LINK_CLASS =
  "group block min-w-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const INTERACTIVE_CARD_CLASS =
  "h-full min-w-0 cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm active:scale-[0.99] motion-reduce:transition-none";

function resolveChangeBadgeVariant(
  percentage: number | null,
  metric: "income" | "expense",
): "success" | "destructive" | "muted" {
  if (percentage === null || percentage === 0) return "muted";
  if (metric === "income") {
    return percentage > 0 ? "success" : "destructive";
  }
  // Para despesas, redução mês a mês é positiva e aumento é sinal de atenção/alerta.
  return percentage < 0 ? "success" : "destructive";
}

function ChangeIcon({ percentage }: { percentage: number | null }) {
  if (percentage === null || percentage === 0) {
    return <Minus className="size-3" aria-hidden="true" />;
  }
  return percentage > 0 ? (
    <ArrowUpRight className="size-3" aria-hidden="true" />
  ) : (
    <ArrowDownRight className="size-3" aria-hidden="true" />
  );
}

export function DashboardKpiCards({
  summary,
  hideValues,
}: DashboardKpiCardsProps) {
  const consolidatedAccountsCount =
    summary.consolidatedAccountsCount ?? summary.activeAccountsCount;
  const investmentsBalance = summary.investmentsBalance ?? 0;
  const investmentAccountsCount = summary.investmentAccountsCount ?? 0;

  const accountsLabel =
    consolidatedAccountsCount === 0
      ? "Nenhuma conta ativa"
      : consolidatedAccountsCount === 1
        ? "1 conta ativa"
        : `${consolidatedAccountsCount} contas ativas`;

  const investmentsLabel =
    investmentAccountsCount === 0
      ? "Nenhuma conta de investimento"
      : investmentAccountsCount === 1
        ? "1 conta de investimento"
        : `${investmentAccountsCount} contas de investimento`;

  const incomeBadgeVariant = resolveChangeBadgeVariant(
    summary.incomeChangePercentage,
    "income",
  );
  const expenseBadgeVariant = resolveChangeBadgeVariant(
    summary.expenseChangePercentage,
    "expense",
  );

  return (
    <div className="grid grid-cols-1 gap-4 @[640px]:grid-cols-2 @[1024px]:grid-cols-4">
      {/* Card 1: Saldo consolidado (exclui contas de investimento) */}
      <Link
        href="/accounts"
        aria-label="Ver contas — Saldo consolidado"
        className={INTERACTIVE_CARD_LINK_CLASS}
      >
        <Card size="sm" className={INTERACTIVE_CARD_CLASS}>
          <CardContent className="flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                Saldo consolidado
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Wallet className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="space-y-1.5">
              <p
                className={cn(
                  "text-2xl font-bold tracking-tight tabular-nums",
                  summary.consolidatedBalance < 0
                    ? "text-destructive"
                    : "text-foreground",
                )}
              >
                <AnimatedMetricNumber
                  value={summary.consolidatedBalance}
                  format="currency"
                  hidden={hideValues}
                />
              </p>
              <p className="text-xs text-muted-foreground">{accountsLabel}</p>
            </div>
          </CardContent>
        </Card>
      </Link>

      {/* Card 2: Saldo em investimentos */}
      <Link
        href="/accounts"
        aria-label="Ver contas — Saldo em investimentos"
        className={INTERACTIVE_CARD_LINK_CLASS}
      >
        <Card size="sm" className={INTERACTIVE_CARD_CLASS}>
          <CardContent className="flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                Saldo em investimentos
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-400">
                <LineChart className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="space-y-1.5">
              <p
                className={cn(
                  "text-2xl font-bold tracking-tight tabular-nums",
                  investmentsBalance < 0
                    ? "text-destructive"
                    : "text-foreground",
                )}
              >
                <AnimatedMetricNumber
                  value={investmentsBalance}
                  format="currency"
                  hidden={hideValues}
                />
              </p>
              <p className="text-xs text-muted-foreground">{investmentsLabel}</p>
            </div>
          </CardContent>
        </Card>
      </Link>

      {/* Card 3: Receitas do mês */}
      <Link
        href="/transactions"
        aria-label="Ver transações — Receitas do mês"
        className={INTERACTIVE_CARD_LINK_CLASS}
      >
        <Card size="sm" className={INTERACTIVE_CARD_CLASS}>
          <CardContent className="flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                Receitas do mês
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="space-y-1.5">
              <p className="text-2xl font-bold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400">
                <AnimatedMetricNumber
                  value={summary.monthlyIncome}
                  format="currency"
                  hidden={hideValues}
                />
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={incomeBadgeVariant} className="tabular-nums">
                  <ChangeIcon percentage={summary.incomeChangePercentage} />
                  {formatPercentageChange(summary.incomeChangePercentage)}
                </Badge>
                {summary.incomeChangePercentage !== null ? (
                  <span className="text-xs text-muted-foreground">
                    vs. mês anterior
                  </span>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>
      </Link>

      {/* Card 4: Despesas do mês */}
      <Link
        href="/transactions"
        aria-label="Ver transações — Despesas do mês"
        className={INTERACTIVE_CARD_LINK_CLASS}
      >
        <Card size="sm" className={INTERACTIVE_CARD_CLASS}>
          <CardContent className="flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                Despesas do mês
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <TrendingDown className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="space-y-1.5">
              <p className="text-2xl font-bold tracking-tight text-rose-600 tabular-nums dark:text-rose-400">
                <AnimatedMetricNumber
                  value={summary.monthlyExpense}
                  format="currency"
                  hidden={hideValues}
                />
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={expenseBadgeVariant} className="tabular-nums">
                  <ChangeIcon percentage={summary.expenseChangePercentage} />
                  {formatPercentageChange(summary.expenseChangePercentage)}
                </Badge>
                {summary.expenseChangePercentage !== null ? (
                  <span className="text-xs text-muted-foreground">
                    vs. mês anterior
                  </span>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>
      </Link>
    </div>
  );
}
