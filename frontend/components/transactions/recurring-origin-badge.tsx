"use client";

import { Repeat } from "lucide-react";

import { formatCivilDate } from "@/components/recurring-transactions/recurring-catalog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface RecurringOriginBadgeProps {
  recurringTransactionId: string | null | undefined;
  recurrenceOccurrenceDate?: string | null;
  compact?: boolean;
  className?: string;
}

/** Selo discreto que identifica transações geradas a partir de regras recorrentes. */
export function RecurringOriginBadge({
  recurringTransactionId,
  recurrenceOccurrenceDate = null,
  compact = false,
  className,
}: RecurringOriginBadgeProps) {
  if (!recurringTransactionId) {
    return null;
  }

  const title = recurrenceOccurrenceDate
    ? `Lançamento recorrente (ocorrência ${formatCivilDate(recurrenceOccurrenceDate)})`
    : "Lançamento originado de regra recorrente";

  return (
    <Badge
      variant="outline"
      title={title}
      className={cn(
        "shrink-0 gap-1 font-normal text-muted-foreground",
        compact ? "px-1.5 py-0 text-[10px]" : "text-xs",
        className,
      )}
    >
      <Repeat
        className={compact ? "size-2.5 shrink-0" : "size-3 shrink-0"}
        aria-hidden="true"
      />
      <span>Recorrente</span>
    </Badge>
  );
}
