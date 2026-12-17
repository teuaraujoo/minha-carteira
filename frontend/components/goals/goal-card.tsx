"use client";

import Link from "next/link";
import { Calendar, Users } from "lucide-react";
import {
  GOAL_STATUS_BADGE_CLASS,
  GOAL_STATUS_BADGE_VARIANT,
  GOAL_STATUS_LABEL,
} from "@/components/goals/goal-catalog";
import { GoalIcon } from "@/components/goals/goal-icon";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyBRL } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { GoalSummaryDto } from "@/services/goals.service";

export function GoalCard({ goal }: { goal: GoalSummaryDto }) {
  const accentColor = goal.color ?? "#00C7C4";
  const progress = goal.progressPercentage ?? 0;
  const isConverted = goal.status === "CONVERTED";

  return (
    <Card className="flex h-full flex-col overflow-hidden border transition-transform hover:-translate-y-0.5 hover:border-[#00C7C4]">
      <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />
      <Link href={`/goals/${encodeURIComponent(goal.id)}`} className="block flex-1 cursor-pointer">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: accentColor }}
              >
                <GoalIcon name={goal.icon} className="size-4" />
              </span>
              <CardTitle className="line-clamp-1 text-base">{goal.name}</CardTitle>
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
        <CardContent className="space-y-4">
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

          {goal.targetDate && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calendar className="size-3.5" />
              <span>Prazo: {new Date(`${goal.targetDate}T12:00:00`).toLocaleDateString("pt-BR")}</span>
            </div>
          )}
        </CardContent>
      </Link>
      {isConverted && goal.convertedGroupId && (
        <CardFooter className="border-t bg-muted/20 px-6 py-2.5">
          <Link
            href={`/groups/${encodeURIComponent(goal.convertedGroupId)}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#015363] hover:underline dark:text-[#00C7C4]"
          >
            <Users className="size-3.5" />
            Ver grupo
          </Link>
        </CardFooter>
      )}
    </Card>
  );
}
