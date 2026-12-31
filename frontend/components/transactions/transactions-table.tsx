"use client";

import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  FileText,
  Trash2,
} from "lucide-react";

import {
  formatDisplayCurrency,
  resolveCategoryIcon,
} from "@/components/accounts/account-catalog";
import {
  formatTransactionDate,
  TRANSACTION_STATUS_META,
} from "@/components/transactions/transaction-catalog";
import { RecurringOriginBadge } from "@/components/transactions/recurring-origin-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import type { AccountDto } from "@/services/accounts.service";
import type { CategoryDto } from "@/services/categories.service";
import type { TransactionDto } from "@/services/transactions.service";

export type TransactionSortField = "date" | "amount";
export type TransactionSortDirection = "asc" | "desc";

interface TransactionsTableProps {
  transactions: TransactionDto[];
  accountsById: Map<string, AccountDto>;
  categoriesById: Map<string, CategoryDto>;
  hideValues: boolean;
  sortField: TransactionSortField;
  sortDirection: TransactionSortDirection;
  hasActiveFilters: boolean;
  onToggleSort: (field: TransactionSortField) => void;
  onSelectTransaction: (transaction: TransactionDto) => void;
  confirmingTransactionId?: string | null;
  onConfirmTransaction: (transaction: TransactionDto) => void;
  onDeleteTransaction: (transaction: TransactionDto) => void;
  onClearFilters: () => void;
}

function SortIndicator({
  active,
  direction,
}: {
  active: boolean;
  direction: TransactionSortDirection;
}) {
  if (!active) {
    return (
      <ArrowUpDown
        className="size-3.5 text-muted-foreground/70"
        aria-hidden="true"
      />
    );
  }

  return direction === "asc" ? (
    <ArrowUp className="size-3.5 text-primary" aria-hidden="true" />
  ) : (
    <ArrowDown className="size-3.5 text-primary" aria-hidden="true" />
  );
}

export function TransactionsTable({
  transactions,
  accountsById,
  categoriesById,
  hideValues,
  sortField,
  sortDirection,
  hasActiveFilters,
  onToggleSort,
  onSelectTransaction,
  confirmingTransactionId = null,
  onConfirmTransaction,
  onDeleteTransaction,
  onClearFilters,
}: TransactionsTableProps) {
  if (transactions.length === 0) {
    return (
      <Empty className="border-border/80 bg-muted/20 py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileText className="size-5" aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Nenhuma transação encontrada</EmptyTitle>
          <EmptyDescription>
            {hasActiveFilters
              ? "Nenhuma movimentação corresponde aos filtros aplicados."
              : "Lance uma receita ou despesa para começar a acompanhar sua movimentação."}
          </EmptyDescription>
        </EmptyHeader>
        {hasActiveFilters ? (
          <EmptyContent>
            <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
              Limpar filtros
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <>
      {/* Visão em cards no mobile e tablet (< 1280px) */}
      <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 xl:hidden">
        {transactions.map((tx) => {
          const isIncome = tx.type === "INCOME";
          const isTransfer = tx.type === "TRANSFER";
          const isPending = tx.status === "PENDING";
          const statusMeta = TRANSACTION_STATUS_META[tx.status];
          const account = accountsById.get(tx.accountId);
          const destinationAccount = tx.destinationAccountId
            ? accountsById.get(tx.destinationAccountId)
            : undefined;
          const category = tx.categoryId
            ? categoriesById.get(tx.categoryId)
            : undefined;
          const categoryName = category?.name ?? "Sem categoria";
          const categoryColor = category?.color ?? "#64748B";
          const CategoryIcon = resolveCategoryIcon(categoryName);

          return (
            <li
              key={tx.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-card shadow-2xs transition-colors hover:bg-muted/30"
            >
              <button
                type="button"
                onClick={() => onSelectTransaction(tx)}
                aria-label={`Ver detalhes da transação ${tx.description}`}
                className="block w-full cursor-pointer rounded-t-2xl p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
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

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {tx.description}
                      </p>
                      {tx.notes ? (
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                          {tx.notes}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums",
                      isTransfer
                        ? "text-[#015363] dark:text-[#00C7C4]"
                        : isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400",
                    )}
                  >
                    {isTransfer ? "" : isIncome ? "+ " : "- "}
                    {formatDisplayCurrency(tx.amount, hideValues)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-foreground">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: account?.color ?? "#64748B" }}
                      aria-hidden="true"
                    />
                    <span className="max-w-32 truncate">
                      {account?.name ?? "Conta removida"}
                    </span>
                    {isTransfer ? (
                      <>
                        <span className="text-muted-foreground">→</span>
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              destinationAccount?.color ?? "#64748B",
                          }}
                          aria-hidden="true"
                        />
                        <span className="max-w-32 truncate">
                          {destinationAccount?.name ?? "Conta removida"}
                        </span>
                      </>
                    ) : null}
                  </span>

                  <Badge variant="outline" className="max-w-full gap-1 font-normal">
                    <CategoryIcon
                      className="size-3 shrink-0"
                      style={{ color: categoryColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{categoryName}</span>
                  </Badge>

                  <Badge variant={statusMeta.badgeVariant}>
                    {statusMeta.label}
                  </Badge>

                  <RecurringOriginBadge
                    compact
                    recurringTransactionId={tx.recurringTransactionId}
                    recurrenceOccurrenceDate={tx.recurrenceOccurrenceDate}
                  />

                  <span className="ml-auto tabular-nums">
                    {formatTransactionDate(tx.transactionDate)}
                  </span>
                </div>
              </button>

              <div className="flex items-center justify-end gap-2 border-t border-border/70 px-3.5 py-2.5">
                {isPending ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={confirmingTransactionId === tx.id}
                    loadingText="Confirmando..."
                    onClick={() => onConfirmTransaction(tx)}
                    aria-label={`Confirmar ${isTransfer ? "transferência" : isIncome ? "receita" : "despesa"} ${tx.description}`}
                    className="border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    Confirmar
                  </Button>
                ) : null}

                <Button
                  type="button"
                  size="icon-sm"
                  variant="destructive"
                  onClick={() => onDeleteTransaction(tx)}
                  aria-label={`Excluir transação ${tx.description}`}
                  title="Excluir transação"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-border bg-card xl:block">
        <table className="w-full min-w-[780px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <th scope="col" className="px-4 py-3.5">
              Descrição
            </th>
            <th scope="col" className="px-4 py-3.5">
              Conta
            </th>
            <th scope="col" className="px-4 py-3.5">
              Categoria
            </th>
            <th scope="col" className="px-4 py-3.5">
              Status
            </th>
            <th
              scope="col"
              aria-sort={
                sortField === "date"
                  ? sortDirection === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
              }
              className="px-4 py-3.5"
            >
              <button
                type="button"
                onClick={() => onToggleSort("date")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Data
                <SortIndicator
                  active={sortField === "date"}
                  direction={sortDirection}
                />
              </button>
            </th>
            <th
              scope="col"
              aria-sort={
                sortField === "amount"
                  ? sortDirection === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
              }
              className="px-4 py-3.5 text-right"
            >
              <button
                type="button"
                onClick={() => onToggleSort("amount")}
                className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Valor
                <SortIndicator
                  active={sortField === "amount"}
                  direction={sortDirection}
                />
              </button>
            </th>
            <th scope="col" className="w-[152px] px-4 py-3.5 text-right">
              Ações
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border/70">
          {transactions.map((tx) => {
            const isIncome = tx.type === "INCOME";
            const isTransfer = tx.type === "TRANSFER";
            const isPending = tx.status === "PENDING";
            const statusMeta = TRANSACTION_STATUS_META[tx.status];
            const account = accountsById.get(tx.accountId);
            const destinationAccount = tx.destinationAccountId
              ? accountsById.get(tx.destinationAccountId)
              : undefined;
            const category = tx.categoryId
              ? categoriesById.get(tx.categoryId)
              : undefined;
            const categoryName = category?.name ?? "Sem categoria";
            const categoryColor = category?.color ?? "#64748B";
            const CategoryIcon = resolveCategoryIcon(categoryName);

            return (
              <tr
                key={tx.id}
                tabIndex={0}
                onClick={() => onSelectTransaction(tx)}
                onKeyDown={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    (event.key === "Enter" || event.key === " ")
                  ) {
                    event.preventDefault();
                    onSelectTransaction(tx);
                  }
                }}
                aria-label={`Ver detalhes da transação ${tx.description}`}
                className="group cursor-pointer transition-colors hover:bg-muted/35 focus-visible:bg-muted/45 focus-visible:outline-none"
              >
                {/* Descrição e observação opcional (notes) */}
                <td className="px-4 py-3.5 align-middle">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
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
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground">{tx.description}</p>
                        <RecurringOriginBadge
                          compact
                          recurringTransactionId={tx.recurringTransactionId}
                          recurrenceOccurrenceDate={tx.recurrenceOccurrenceDate}
                        />
                      </div>
                      {tx.notes ? (
                        <p
                          title={tx.notes}
                          className="mt-0.5 line-clamp-1 max-w-xs text-xs text-muted-foreground"
                        >
                          {tx.notes}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </td>

                {/* Conta */}
                <td className="px-4 py-3.5 align-middle">
                  <div className="inline-flex flex-wrap items-center gap-1.5 text-sm text-foreground">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: account?.color ?? "#64748B" }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {account?.name ?? "Conta removida"}
                    </span>
                    {isTransfer ? (
                      <>
                        <span className="text-xs text-muted-foreground">→</span>
                        <span
                          className="size-2.5 shrink-0 rounded-full"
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
                </td>

                {/* Categoria */}
                <td className="px-4 py-3.5 align-middle">
                  <Badge variant="outline" className="gap-1.5 font-normal">
                    <CategoryIcon
                      className="size-3.5 shrink-0"
                      style={{ color: categoryColor }}
                      aria-hidden="true"
                    />
                    <span>{categoryName}</span>
                  </Badge>
                </td>

                {/* Status */}
                <td className="px-4 py-3.5 align-middle">
                  <Badge variant={statusMeta.badgeVariant}>
                    {statusMeta.label}
                  </Badge>
                </td>

                {/* Data */}
                <td className="px-4 py-3.5 align-middle whitespace-nowrap text-muted-foreground tabular-nums">
                  {formatTransactionDate(tx.transactionDate)}
                </td>

                {/* Valor */}
                <td
                  className={cn(
                    "px-4 py-3.5 text-right align-middle font-semibold whitespace-nowrap tabular-nums",
                    isTransfer
                      ? "text-[#015363] dark:text-[#00C7C4]"
                      : isIncome
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400",
                  )}
                >
                  {isTransfer ? "" : isIncome ? "+ " : "- "}
                  {formatDisplayCurrency(tx.amount, hideValues)}
                </td>

                {/* Ações da linha */}
                <td className="px-4 py-3.5 text-right align-middle">
                  <div
                    className={cn(
                      "inline-flex items-center justify-end gap-1.5 transition-opacity duration-150",
                      "md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
                    )}
                  >
                    {isPending ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        loading={confirmingTransactionId === tx.id}
                        loadingText="Confirmando..."
                        onClick={(event) => {
                          event.stopPropagation();
                          onConfirmTransaction(tx);
                        }}
                        aria-label={`Confirmar ${isTransfer ? "transferência" : isIncome ? "receita" : "despesa"} ${tx.description}`}
                        title={
                          isTransfer
                            ? "Confirmar transferência"
                            : isIncome
                              ? "Confirmar receita"
                              : "Confirmar despesa"
                        }
                        className="border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Confirmar
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="icon-xs"
                      variant="destructive"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDeleteTransaction(tx);
                      }}
                      aria-label={`Excluir transação ${tx.description}`}
                      title="Excluir transação"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}
