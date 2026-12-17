"use client";

import { createElement } from "react";
import Link from "next/link";
import { ArrowRight, ChartPie } from "lucide-react";

import {
  BUDGET_ALERT_STATUS_META,
  formatBudgetPercentage,
  formatCompetenceLabel,
} from "@/components/budgets/budget-catalog";
import { resolveCategoryIconByKey } from "@/components/categories/category-catalog";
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
import type { DashboardBudgetsBlockDto } from "@/services/dashboard.service";

interface DashboardBudgetsCardProps {
  budgets: DashboardBudgetsBlockDto;
  hideValues: boolean;
}

export function DashboardBudgetsCard({
  budgets,
  hideValues,
}: DashboardBudgetsCardProps) {
  const { summary, items } = budgets;
  const overallWidth = Math.min(100, Math.max(0, summary.overallPercentage));
  const overallBarColor =
    summary.exceededCount > 0 || summary.overallPercentage >= 100
      ? "bg-rose-600 dark:bg-rose-500"
      : summary.warningCount > 0 || summary.overallPercentage >= 80
        ? "bg-amber-500 dark:bg-amber-400"
        : "bg-emerald-600 dark:bg-emerald-500";

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle>
            <h3>Orçamentos do Mês</h3>
          </CardTitle>
          <CardDescription>
            Acompanhamento de limites em{" "}
            {formatCompetenceLabel(budgets.year, budgets.month)}.
          </CardDescription>
        </div>
        <CardAction>
          <Link
            href="/budgets"
            className={cn(
              buttonVariants({ variant: "ghost", size: "xs" }),
              "gap-1 text-primary",
            )}
          >
            Gerenciar orçamentos
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {summary.totalBudgets === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 p-6 text-center">
            <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <ChartPie className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">
              Nenhum orçamento definido para este mês
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Defina tetos de gastos por categoria para receber alertas ao se
              aproximar de 80% ou 100% do limite.
            </p>
            <Link
              href="/budgets"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "mt-4",
              )}
            >
              Configurar orçamentos
            </Link>
          </div>
        ) : (
          <>
            {/* Resumo consolidado do mês */}
            <div className="space-y-2 rounded-xl border border-border/80 bg-muted/30 p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Consumido{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatDisplayCurrency(summary.totalSpent, hideValues)}
                  </span>{" "}
                  de{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatDisplayCurrency(summary.totalLimit, hideValues)}
                  </span>
                </p>
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  {formatBudgetPercentage(summary.overallPercentage)}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Uso total dos orçamentos do mês"
                aria-valuenow={Math.round(summary.overallPercentage)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    overallBarColor,
                  )}
                  style={{ width: `${overallWidth}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {summary.onTrackCount > 0 ? (
                  <Badge variant="success">
                    {summary.onTrackCount} no limite
                  </Badge>
                ) : null}
                {summary.warningCount > 0 ? (
                  <Badge variant="warning">
                    {summary.warningCount} em atenção
                  </Badge>
                ) : null}
                {summary.exceededCount > 0 ? (
                  <Badge variant="destructive">
                    {summary.exceededCount} estourado(s)
                  </Badge>
                ) : null}
              </div>
            </div>

            {/* Top 5 categorias por maior uso */}
            <ul className="space-y-3">
              {items.map((item) => {
                const statusMeta = BUDGET_ALERT_STATUS_META[item.alertStatus];
                const barWidth = Math.min(100, Math.max(0, item.usagePercentage));
                const categoryColor = item.categoryColor ?? "#64748B";
                const categoryIcon = resolveCategoryIconByKey(item.categoryIcon);

                return (
                  <li key={item.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex size-6 shrink-0 items-center justify-center rounded-md text-white"
                          style={{ backgroundColor: categoryColor }}
                          aria-hidden="true"
                        >
                          {createElement(categoryIcon, { className: "size-3.5" })}
                        </span>
                        <span className="truncate text-sm font-medium text-foreground">
                          {item.categoryName}
                        </span>
                        <Badge variant={statusMeta.badgeVariant}>
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-xs font-semibold tabular-nums",
                          statusMeta.percentClassName,
                        )}
                      >
                        {formatBudgetPercentage(item.usagePercentage)}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`Uso do orçamento de ${item.categoryName}`}
                      aria-valuenow={Math.round(item.usagePercentage)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          statusMeta.barClassName,
                        )}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                      <span>
                        Gasto: {formatDisplayCurrency(item.spentAmount, hideValues)}
                      </span>
                      <span>
                        Limite: {formatDisplayCurrency(item.limitAmount, hideValues)}
                      </span>
                    </div>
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
