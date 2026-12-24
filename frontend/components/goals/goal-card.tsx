"use client";

import Link from "next/link";
import { ArrowRight, Calendar, Users } from "lucide-react";
import {
  GOAL_STATUS_BADGE_CLASS,
  GOAL_STATUS_BADGE_VARIANT,
  GOAL_STATUS_LABEL,
} from "@/components/goals/goal-catalog";
import { GoalIcon } from "@/components/goals/goal-icon";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DeadlineAlert } from "@/components/ui/deadline-alert";
import { formatTargetDateBR, getDeadlineAlert } from "@/lib/deadline-alert";
import { formatCurrencyBRL } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { GoalSummaryDto } from "@/services/goals.service";

export function GoalCard({ goal }: { goal: GoalSummaryDto }) {
  const accentColor = goal.color ?? "#00C7C4";
  const progress = goal.progressPercentage ?? 0;
  const isConverted = goal.status === "CONVERTED";
  const deadlineAlert = getDeadlineAlert(goal.targetDate, {
    isActive: goal.status === "ACTIVE" || goal.status === "PAUSED",
    entityLabel: "meta",
  });

  const body = (
    <>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg text-white",
                isConverted && "opacity-55 grayscale",
              )}
              style={{ backgroundColor: accentColor }}
            >
              <GoalIcon name={goal.icon} className="size-4" />
            </span>
            <CardTitle
              className={cn(
                "line-clamp-1 text-base",
                isConverted && "text-muted-foreground",
              )}
            >
              {goal.name}
            </CardTitle>
          </div>
          <Badge
            variant={GOAL_STATUS_BADGE_VARIANT[goal.status]}
            className={cn("shrink-0 gap-1.5", GOAL_STATUS_BADGE_CLASS[goal.status])}
          >
            {isConverted && (
              <span className="size-1.5 rounded-full bg-[#00C7C4]" aria-hidden="true" />
            )}
            {GOAL_STATUS_LABEL[goal.status]}
          </Badge>
        </div>
        {goal.description && (
          <p className="line-clamp-2 pt-1 text-sm text-muted-foreground">{goal.description}</p>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {isConverted ? (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">Acumulado</p>
            <p
              aria-label="Valor indisponível, meta convertida em grupo"
              className="text-2xl font-bold tracking-widest text-muted-foreground/70"
            >
              ---
            </p>
            <p className="text-xs text-muted-foreground">
              Meta inativa — valores acompanhados no grupo compartilhado.
            </p>
          </div>
        ) : (
          <>
            <div>
              <p className="text-xs text-muted-foreground">Acumulado</p>
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {formatCurrencyBRL(goal.currentAmount)}
              </p>
              {goal.targetAmount !== null && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Objetivo: {formatCurrencyBRL(goal.targetAmount)} ({progress}%)
                </p>
              )}
            </div>

            {goal.targetAmount !== null && (
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, progress)}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                </div>
                {goal.remainingAmount !== null && goal.remainingAmount > 0 && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Faltam {formatCurrencyBRL(goal.remainingAmount)}
                  </p>
                )}
              </div>
            )}

            {(goal.targetDate || deadlineAlert) && (
              <div className="mt-auto space-y-2.5 pt-1">
                {goal.targetDate && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Calendar className="size-3.5" />
                    <span>Prazo: {formatTargetDateBR(goal.targetDate)}</span>
                  </div>
                )}

                <DeadlineAlert alert={deadlineAlert} variant="compact" />
              </div>
            )}
          </>
        )}
      </CardContent>
    </>
  );

  return (
    <Card
      className={cn(
        "flex h-full flex-col overflow-hidden border",
        isConverted
          ? "border-dashed bg-muted/25"
          : "transition-transform hover:-translate-y-0.5 hover:border-[#00C7C4]",
      )}
    >
      <div
        className={cn("h-1.5 w-full shrink-0", isConverted && "bg-muted-foreground/25")}
        style={isConverted ? undefined : { backgroundColor: accentColor }}
      />
      {isConverted ? (
        <div className="flex flex-1 flex-col select-none">{body}</div>
      ) : (
        <Link href={`/goals/${encodeURIComponent(goal.id)}`} className="flex flex-1 cursor-pointer flex-col">
          {body}
        </Link>
      )}
      {isConverted && goal.convertedGroupId && (
        <CardFooter className="border-t bg-card/80 px-6 py-3">
          <Link
            href={`/groups/${encodeURIComponent(goal.convertedGroupId)}`}
            className={buttonVariants({
              className:
                "w-full justify-center gap-2 bg-[#015363] font-semibold text-white shadow-xs hover:bg-[#012048] dark:bg-[#00C7C4] dark:text-[#012048] dark:hover:bg-[#00C7C4]/90",
            })}
          >
            <Users className="size-4" />
            Ver grupo
            <ArrowRight className="size-4" />
          </Link>
        </CardFooter>
      )}
    </Card>
  );
}
