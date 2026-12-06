"use client";

import Link from "next/link";
import { Calendar, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { GroupSummaryDto } from "@/services/groups.service";

const statusLabel: Record<GroupSummaryDto["status"], string> = {
  ACTIVE: "Ativo",
  COMPLETED: "Concluído",
  CANCELLED: "Encerrado",
};

const statusVariant: Record<GroupSummaryDto["status"], "default" | "secondary" | "destructive"> = {
  ACTIVE: "default",
  COMPLETED: "secondary",
  CANCELLED: "destructive",
};

export function GroupCard({ group }: { group: GroupSummaryDto }) {
  const progress = group.progressPercentage ?? 0;

  return (
    <Link href={`/groups/${group.id}`} className="block transition-transform hover:-translate-y-0.5">
      <Card className="h-full cursor-pointer border hover:border-[#00C7C4]">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="line-clamp-1 text-lg">{group.name}</CardTitle>
            <Badge variant={statusVariant[group.status]}>{statusLabel[group.status]}</Badge>
          </div>
          {group.description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{group.description}</p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-xs text-muted-foreground">Acumulado</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {formatCurrencyBRL(group.amount)}
            </p>
            {group.goal !== null && (
              <p className="text-xs text-muted-foreground tabular-nums">
                Meta: {formatCurrencyBRL(group.goal)} ({progress}%)
              </p>
            )}
          </div>

          {group.goal !== null && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#015363] to-[#00C7C4] transition-all"
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" />
              {group.totalIntegrants} {group.totalIntegrants === 1 ? "integrante" : "integrantes"}
            </span>
            {group.targetDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3.5" />
                {new Date(group.targetDate).toLocaleDateString("pt-BR")}
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
