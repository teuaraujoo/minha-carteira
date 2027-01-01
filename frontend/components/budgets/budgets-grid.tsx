"use client";

import { createElement } from "react";
import {
  ChartPie,
  Clock,
  Copy,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";

import {
  BUDGET_ALERT_STATUS_META,
  formatBudgetPercentage,
} from "@/components/budgets/budget-catalog";
import { resolveCategoryIconByKey } from "@/components/categories/category-catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { formatDisplayCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { BudgetDto } from "@/services/budgets.service";

interface BudgetsGridProps {
  budgets: BudgetDto[];
  hideValues: boolean;
  hasActiveFilters: boolean;
  isLoading?: boolean;
  isCopying?: boolean;
  onCreateClick: () => void;
  onCopyPreviousClick: () => void;
  onEditBudget: (budget: BudgetDto) => void;
  onRequestDelete: (budget: BudgetDto) => void;
  onClearFilters: () => void;
}

export function BudgetsGrid({
  budgets,
  hideValues,
  hasActiveFilters,
  isLoading = false,
  isCopying = false,
  onCreateClick,
  onCopyPreviousClick,
  onEditBudget,
  onRequestDelete,
  onClearFilters,
}: BudgetsGridProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-14 text-center text-sm text-muted-foreground">
          Carregando orçamentos...
        </CardContent>
      </Card>
    );
  }

  if (budgets.length === 0) {
    return (
      <Empty className="border border-border/80 bg-muted/20 py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ChartPie className="size-5" aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Nenhum orçamento encontrado</EmptyTitle>
          <EmptyDescription>
            {hasActiveFilters
              ? "Nenhum orçamento corresponde aos filtros aplicados neste mês."
              : "Defina tetos de gasto por categoria neste mês ou copie os orçamentos ativos do mês anterior."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row flex-wrap justify-center gap-2.5">
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClearFilters}
            >
              Limpar filtros
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={isCopying}
              loadingText="Copiando..."
              onClick={onCopyPreviousClick}
            >
              <Copy className="size-4" aria-hidden="true" />
              Copiar mês anterior
            </Button>
          )}
          <Button type="button" size="sm" onClick={onCreateClick}>
            <Plus className="size-4" aria-hidden="true" />
            Novo orçamento
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <div className="@container">
      <ul className="grid grid-cols-1 gap-4 @[640px]:grid-cols-2 @[1060px]:grid-cols-3">
        {budgets.map((item) => {
          const statusMeta = BUDGET_ALERT_STATUS_META[item.alertStatus];
          const categoryColor = item.category.color ?? "#64748B";
          const barWidth = Math.min(100, Math.max(0, item.usagePercentage));
          const isExceeded = item.remainingAmount < 0;

          return (
            <li key={item.id} className="min-w-0">
              <Card className="h-full justify-between gap-4 py-4 transition-colors hover:border-border/90">
                <CardContent className="flex flex-1 flex-col justify-between gap-4 px-4 sm:px-5">
                  {/* 1. Cabeçalho: categoria + badge de status */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background shadow-2xs"
                        style={{ color: categoryColor }}
                      >
                        {createElement(
                          resolveCategoryIconByKey(item.category.icon),
                          {
                            className: "size-4",
                            "aria-hidden": true,
                          },
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3
                            title={item.category.name}
                            className="truncate text-sm font-semibold text-foreground"
                          >
                            {item.category.name}
                          </h3>
                          {item.category.status === "INACTIVE" ? (
                            <Badge variant="muted" className="shrink-0 text-[10px]">
                              Inativa
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Limite:{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {formatDisplayCurrency(item.limitAmount, hideValues)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <Badge variant={statusMeta.badgeVariant} className="shrink-0">
                      {statusMeta.label}
                    </Badge>
                  </div>

                  {/* 2. Consumo, barra de progresso e restante */}
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                        {formatDisplayCurrency(item.spentAmount, hideValues)}
                      </p>
                      <span
                        className={cn(
                          "text-xs font-semibold tabular-nums",
                          statusMeta.percentClassName,
                        )}
                      >
                        {formatBudgetPercentage(item.usagePercentage)}
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`Consumo do orçamento de ${item.category.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(Math.min(100, item.usagePercentage))}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width] duration-300",
                          statusMeta.barClassName,
                        )}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={cn(
                          "font-medium tabular-nums",
                          isExceeded
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-muted-foreground",
                        )}
                      >
                        {isExceeded
                          ? `Excedido em ${formatDisplayCurrency(
                              Math.abs(item.remainingAmount),
                              hideValues,
                            )}`
                          : `Restam ${formatDisplayCurrency(
                              item.remainingAmount,
                              hideValues,
                            )}`}
                      </span>
                      {item.autoRenew ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-teal-500/25 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-[#015363] dark:border-[#00C7C4]/30 dark:bg-[#00C7C4]/10 dark:text-[#00C7C4]">
                          <Repeat className="size-3" aria-hidden="true" />
                          Repete todo mês
                        </span>
                      ) : null}
                    </div>

                    {item.pendingAmount > 0 ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/8 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          + {formatDisplayCurrency(item.pendingAmount, hideValues)}{" "}
                          pendente neste mês
                        </span>
                      </div>
                    ) : null}

                    {item.notes ? (
                      <p
                        title={item.notes}
                        className="line-clamp-2 text-xs leading-relaxed text-muted-foreground"
                      >
                        {item.notes}
                      </p>
                    ) : null}
                  </div>

                  {/* 3. Ações do card */}
                  <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onEditBudget(item)}
                      aria-label={`Editar orçamento de ${item.category.name}`}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      Editar
                    </Button>

                    <Button
                      type="button"
                      variant="destructive"
                      size="icon-sm"
                      onClick={() => onRequestDelete(item)}
                      aria-label={`Excluir orçamento de ${item.category.name}`}
                      title="Excluir orçamento"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
