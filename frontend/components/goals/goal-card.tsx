"use client";

import Link from "next/link";
import { Calendar } from "lucide-react";
import {
  GOAL_STATUS_BADGE_VARIANT,
  GOAL_STATUS_LABEL,
} from "@/components/goals/goal-catalog";
import { GoalIcon } from "@/components/goals/goal-icon";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { GoalSummaryDto } from "@/services/goals.service";

export function GoalCard({ goal }: { goal: GoalSummaryDto }) {
  const accentColor = goal.color ?? "#00C7C4";
  const progress = goal.progressPercentage ?? 0;

  return (
    <Link href={`/goals/${goal.id}`} className="block transition-transform hover:-translate-y-0.5">
      <Card className="h-full cursor-pointer overflow-hidden border hover:border-[#00C7C4]">
        <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />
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
            <Badge variant={GOAL_STATUS_BADGE_VARIANT[goal.status]}>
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
      </Card>
    </Link>
  );
}
