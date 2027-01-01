"use client";

import Link from "next/link";
import { Calendar, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeadlineAlert } from "@/components/ui/deadline-alert";
import { formatTargetDateBR, getDeadlineAlert } from "@/lib/deadline-alert";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { GroupSummaryDto } from "@/services/groups.service";

const statusConfig: Record<
  GroupSummaryDto["status"],
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    hoverBorderClass: string;
    amountClass: string;
    progressBarClass: string;
  }
> = {
  ACTIVE: {
    label: "Ativo",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
    hoverBorderClass: "hover:border-emerald-500/60",
    amountClass: "text-emerald-700 dark:text-emerald-400",
    progressBarClass: "bg-gradient-to-r from-emerald-500 to-[#00C7C4]",
  },
  COMPLETED: {
    label: "Concluído",
    badgeClass: "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-400",
    dotClass: "bg-sky-500",
    hoverBorderClass: "hover:border-sky-500/60",
    amountClass: "text-sky-700 dark:text-sky-400",
    progressBarClass: "bg-gradient-to-r from-sky-500 to-cyan-500",
  },
  CANCELLED: {
    label: "Encerrado",
    badgeClass: "border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-400",
    dotClass: "bg-red-500",
    hoverBorderClass: "hover:border-red-500/50",
    amountClass: "text-muted-foreground",
    progressBarClass: "bg-red-400",
  },
};

export function GroupCard({ group }: { group: GroupSummaryDto }) {
  const progress = group.progressPercentage ?? 0;
  const style = statusConfig[group.status];
  const deadlineAlert = getDeadlineAlert(group.targetDate, {
    isActive: group.status === "ACTIVE",
    entityLabel: "grupo",
  });

  return (
    <Link href={`/groups/${group.id}`} className="block h-full transition-transform hover:-translate-y-0.5">
      <Card className={`flex h-full cursor-pointer flex-col overflow-hidden border transition-colors ${style.hoverBorderClass}`}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="line-clamp-1 min-w-0 text-lg">{group.name}</CardTitle>
            <Badge variant="outline" className={`shrink-0 gap-1.5 ${style.badgeClass}`}>
              <span className={`size-1.5 rounded-full ${style.dotClass}`} />
              {style.label}
            </Badge>
          </div>
          {group.description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{group.description}</p>
          )}
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Acumulado</p>
            <p className={`text-2xl font-bold tabular-nums ${style.amountClass}`}>
              {formatCurrencyBRL(group.amount)}
            </p>
            {group.goal !== null && (
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                Meta: {formatCurrencyBRL(group.goal)} ({progress}%)
              </p>
            )}
          </div>

          {group.goal !== null && (
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${style.progressBarClass}`}
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </div>
          )}

          <div className="mt-auto space-y-2.5 pt-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-3.5 text-[#015363] dark:text-[#00C7C4]" />
                {group.totalIntegrants} {group.totalIntegrants === 1 ? "integrante" : "integrantes"}
              </span>
              {group.targetDate && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-amber-600 dark:text-amber-400" />
                  {formatTargetDateBR(group.targetDate)}
                </span>
              )}
            </div>

            <DeadlineAlert alert={deadlineAlert} variant="compact" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
