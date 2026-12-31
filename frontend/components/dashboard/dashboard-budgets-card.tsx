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
  const showConsolidatedSummary = summary.totalBudgets > 1;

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
            {/* Resumo compacto exibido apenas quando há 2 ou mais orçamentos no mês */}
            {showConsolidatedSummary ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                <p className="text-xs text-muted-foreground">
                  Consumido{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatDisplayCurrency(summary.totalSpent, hideValues)}
                  </span>{" "}
                  de{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatDisplayCurrency(summary.totalLimit, hideValues)}
                  </span>{" "}
                  <span className="font-semibold text-foreground tabular-nums">
                    · {formatBudgetPercentage(summary.overallPercentage)}
                  </span>
                </p>

                {summary.warningCount > 0 || summary.exceededCount > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {summary.warningCount > 0 ? (
                      <Badge variant="warning">
                        {summary.warningCount} em atenção
                      </Badge>
                    ) : null}
                    {summary.exceededCount > 0 ? (
                      <Badge variant="destructive">
                        {summary.exceededCount}{" "}
                        {summary.exceededCount === 1
                          ? "estourado"
                          : "estourados"}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Top 5 categorias por maior uso em formato compacto */}
            <ul className="space-y-3.5">
              {items.map((item) => {
                const statusMeta = BUDGET_ALERT_STATUS_META[item.alertStatus];
                const barWidth = Math.min(100, Math.max(0, item.usagePercentage));
                const categoryColor = item.categoryColor ?? "#64748B";
                const categoryIcon = resolveCategoryIconByKey(item.categoryIcon);
                const showAlertBadge = item.alertStatus !== "ON_TRACK";

                return (
                  <li key={item.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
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
                        {showAlertBadge ? (
                          <Badge variant={statusMeta.badgeVariant}>
                            {statusMeta.label}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-baseline gap-1.5 text-xs tabular-nums">
                        <span className="font-medium text-foreground">
                          {formatDisplayCurrency(item.spentAmount, hideValues)}
                        </span>
                        <span className="text-muted-foreground">
                          / {formatDisplayCurrency(item.limitAmount, hideValues)}
                        </span>
                        <span
                          className={cn(
                            "font-semibold",
                            statusMeta.percentClassName,
                          )}
                        >
                          · {formatBudgetPercentage(item.usagePercentage)}
                        </span>
                      </div>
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
