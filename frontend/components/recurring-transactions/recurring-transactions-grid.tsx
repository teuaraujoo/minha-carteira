"use client";

import { createElement } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  Pencil,
  Play,
  Plus,
  Power,
  Repeat,
  RotateCcw,
  Trash2,
} from "lucide-react";

import { resolveCategoryIconByKey } from "@/components/categories/category-catalog";
import {
  formatCivilDate,
  formatRecurrenceCadence,
  RECURRING_STATUS_META,
} from "@/components/recurring-transactions/recurring-catalog";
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
import type { AccountDto } from "@/services/accounts.service";
import type { CategoryDto } from "@/services/categories.service";
import type { RecurringTransactionDto } from "@/services/recurring-transactions.service";

interface RecurringTransactionsGridProps {
  recurringTransactions: RecurringTransactionDto[];
  accountsById: Map<string, AccountDto>;
  categoriesById: Map<string, CategoryDto>;
  hideValues: boolean;
  hasActiveFilters: boolean;
  isLoading?: boolean;
  pendingStatusId?: string | null;
  pendingProcessNowId?: string | null;
  onCreateClick: () => void;
  onEditRecurring: (item: RecurringTransactionDto) => void;
  onToggleStatus: (item: RecurringTransactionDto) => void;
  onProcessNow: (item: RecurringTransactionDto) => void;
  onRequestDelete: (item: RecurringTransactionDto) => void;
  onClearFilters: () => void;
}

export function RecurringTransactionsGrid({
  recurringTransactions,
  accountsById,
  categoriesById,
  hideValues,
  hasActiveFilters,
  isLoading = false,
  pendingStatusId = null,
  pendingProcessNowId = null,
  onCreateClick,
  onEditRecurring,
  onToggleStatus,
  onProcessNow,
  onRequestDelete,
  onClearFilters,
}: RecurringTransactionsGridProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-14 text-center text-sm text-muted-foreground">
          Carregando recorrências...
        </CardContent>
      </Card>
    );
  }

  if (recurringTransactions.length === 0) {
    return (
      <Empty className="border border-border/80 bg-muted/20 py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Repeat className="size-5" aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Nenhuma recorrência encontrada</EmptyTitle>
          <EmptyDescription>
            {hasActiveFilters
              ? "Nenhuma regra recorrente corresponde aos filtros aplicados."
              : "Cadastre salários, aluguel, assinaturas ou contas fixas para acompanhar suas próximas ocorrências."}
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
          ) : null}
          <Button type="button" size="sm" onClick={onCreateClick}>
            <Plus className="size-4" aria-hidden="true" />
            Nova recorrência
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <div className="@container">
      <ul className="grid grid-cols-1 gap-4 @[640px]:grid-cols-2 @[1060px]:grid-cols-3">
        {recurringTransactions.map((item) => {
        const isIncome = item.type === "INCOME";
        const isTransfer = item.type === "TRANSFER";
        const isActive = item.status === "ACTIVE";
        const isClosed = item.status === "CLOSED";
        const statusMeta = RECURRING_STATUS_META[item.status];
        const account = item.accountId
          ? accountsById.get(item.accountId)
          : undefined;
        const destinationAccount = item.destinationAccountId
          ? accountsById.get(item.destinationAccountId)
          : undefined;
        const category = item.categoryId
          ? categoriesById.get(item.categoryId)
          : undefined;
        const categoryName = category?.name ?? "Sem categoria";
        const categoryColor = category?.color ?? "#64748B";
        const isTogglingStatus = pendingStatusId === item.id;
        const isProcessingNow = pendingProcessNowId === item.id;
        const hasActiveAccount = Boolean(account && account.status === "ACTIVE");
        const hasActiveDestination =
          !isTransfer ||
          Boolean(destinationAccount && destinationAccount.status === "ACTIVE");
        const canProcessNow = hasActiveAccount && hasActiveDestination;

        return (
          <li key={item.id} className="min-w-0">
            <Card className="h-full justify-between gap-4 py-4 transition-colors hover:border-border/90">
              <CardContent className="flex flex-1 flex-col justify-between gap-4 px-4 sm:px-5">
                {/* 1. Cabeçalho do card: direção + nome + conta + status */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span
                      className={cn(
                        "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl",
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

                    <div className="min-w-0 flex-1">
                      <h3
                        title={item.name}
                        className="truncate text-sm font-semibold text-foreground"
                      >
                        {item.name}
                      </h3>

                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: account?.color ?? "#64748B",
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {account?.name ?? "Conta removida"}
                        </span>
                        {isTransfer ? (
                          <>
                            <span aria-hidden="true">→</span>
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  destinationAccount?.color ?? "#64748B",
                              }}
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {destinationAccount?.name ?? "Conta removida"}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <Badge variant={statusMeta.badgeVariant} className="shrink-0">
                    {statusMeta.label}
                  </Badge>
                </div>

                {/* 2. Valor em destaque + categoria + descrição opcional */}
                <div className="space-y-2.5">
                  <p
                    className={cn(
                      "text-xl font-bold tracking-tight tabular-nums",
                      isTransfer
                        ? "text-[#015363] dark:text-[#00C7C4]"
                        : isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400",
                    )}
                  >
                    {isTransfer ? "" : isIncome ? "+ " : "- "}
                    {formatDisplayCurrency(item.amount, hideValues)}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className="max-w-full gap-1.5 font-normal"
                    >
                      {createElement(resolveCategoryIconByKey(category?.icon), {
                        className: "size-3 shrink-0",
                        style: { color: categoryColor },
                        "aria-hidden": true,
                      })}
                      <span className="truncate">{categoryName}</span>
                    </Badge>
                  </div>

                  {item.description ? (
                    <p
                      title={item.description}
                      className="line-clamp-2 text-xs leading-relaxed text-muted-foreground"
                    >
                      {item.description}
                    </p>
                  ) : null}
                </div>

                {/* 3. Metadados da agenda (intervalo, início e próxima ocorrência) */}
                <div className="@container space-y-2">
                  <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-border/70 bg-muted/35 p-2.5 @[310px]:grid-cols-3">
                    <div className="min-w-0">
                      <dt className="truncate text-[11px] font-medium text-muted-foreground">
                        Intervalo
                      </dt>
                      <dd
                        title={formatRecurrenceCadence(
                          item.frequency,
                          item.interval,
                        )}
                        className="mt-0.5 truncate text-xs font-semibold text-foreground"
                      >
                        {formatRecurrenceCadence(item.frequency, item.interval)}
                      </dd>
                    </div>

                    <div className="min-w-0">
                      <dt className="truncate text-[11px] font-medium text-muted-foreground">
                        Início
                      </dt>
                      <dd className="mt-0.5 text-xs font-medium text-foreground tabular-nums">
                        {formatCivilDate(item.startDate)}
                      </dd>
                    </div>

                    <div className="col-span-2 min-w-0 @[310px]:col-span-1">
                      <dt className="flex items-center gap-1 truncate text-[11px] font-medium text-muted-foreground">
                        <CalendarClock
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {isClosed ? "Última ocorrência" : "Próxima"}
                        </span>
                      </dt>
                      <dd
                        className={cn(
                          "mt-0.5 text-xs font-semibold tabular-nums",
                          isActive
                            ? "text-primary"
                            : "text-muted-foreground",
                        )}
                      >
                        {formatCivilDate(item.nextRunDate)}
                      </dd>
                    </div>
                  </dl>

                  {item.endDate ? (
                    <p className="text-[11px] text-muted-foreground">
                      {isClosed ? "Encerrada em" : "Encerra em"}{" "}
                      {formatCivilDate(item.endDate)}
                    </p>
                  ) : null}
                </div>

                {/* 4. Rodapé de ações do card */}
                <div className="space-y-2 border-t border-border/70 pt-3">
                  {isClosed ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-xs text-muted-foreground">
                        Regra encerrada (somente leitura)
                      </span>
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon-sm"
                        onClick={() => onRequestDelete(item)}
                        aria-label={`Excluir recorrência ${item.name}`}
                        title="Excluir recorrência"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      {isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          className="w-full"
                          disabled={!canProcessNow || isProcessingNow}
                          onClick={() => onProcessNow(item)}
                          title={
                            canProcessNow
                              ? "Processar ocorrência atual agora"
                              : isTransfer
                                ? "Vincule contas de origem e destino ativas para processar"
                                : "Vincule uma conta ativa para processar"
                          }
                          aria-label={`Processar agora recorrência ${item.name}`}
                        >
                          <Play className="size-3.5" aria-hidden="true" />
                          Processar agora
                        </Button>
                      ) : null}

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-w-0 flex-1 shrink"
                          onClick={() => onEditRecurring(item)}
                          aria-label={`Editar recorrência ${item.name}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          <span className="truncate">Editar</span>
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-w-0 flex-1 shrink"
                          loading={isTogglingStatus}
                          loadingText={
                            isActive ? "Desativando..." : "Reativando..."
                          }
                          onClick={() => onToggleStatus(item)}
                          aria-label={
                            isActive
                              ? `Desativar recorrência ${item.name}`
                              : `Reativar recorrência ${item.name}`
                          }
                        >
                          {isActive ? (
                            <>
                              <Power className="size-3.5" aria-hidden="true" />
                              <span className="truncate">Desativar</span>
                            </>
                          ) : (
                            <>
                              <RotateCcw
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              <span className="truncate">Reativar</span>
                            </>
                          )}
                        </Button>

                        <Button
                          type="button"
                          variant="destructive"
                          size="icon-sm"
                          onClick={() => onRequestDelete(item)}
                          aria-label={`Excluir recorrência ${item.name}`}
                          title="Excluir recorrência"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </>
                  )}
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
