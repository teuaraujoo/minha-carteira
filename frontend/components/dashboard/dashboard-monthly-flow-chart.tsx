"use client";

import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { formatCompetenceLabel } from "@/components/budgets/budget-catalog";
import { formatMonthShortLabel } from "@/components/dashboard/dashboard-catalog";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatDisplayCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { DashboardMonthlyFlowItemDto } from "@/services/dashboard.service";

interface DashboardMonthlyFlowChartProps {
  monthlyFlow: DashboardMonthlyFlowItemDto[];
  monthlyResult: number;
  hideValues: boolean;
}

interface MonthlyFlowChartPoint extends DashboardMonthlyFlowItemDto {
  shortLabel: string;
  fullLabel: string;
}

const monthlyFlowChartConfig = {
  income: {
    label: "Receitas",
    color: "#16A34A",
  },
  expense: {
    label: "Despesas",
    color: "#DC2626",
  },
} satisfies ChartConfig;

interface CustomTooltipPayloadEntry {
  payload?: MonthlyFlowChartPoint;
}

function MonthlyFlowTooltipContent({
  active,
  payload,
  hideValues,
}: {
  active?: boolean;
  payload?: readonly CustomTooltipPayloadEntry[];
  hideValues: boolean;
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const point = payload[0]?.payload;
  if (!point) {
    return null;
  }

  const resultPositive = point.result >= 0;

  return (
    <div className="grid min-w-48 max-w-[calc(100vw-2rem)] gap-2 rounded-xl border border-border/80 bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-lg">
      <div className="font-semibold text-foreground">{point.fullLabel}</div>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 shrink-0 rounded-full bg-emerald-600"
              aria-hidden="true"
            />
            Receitas
          </span>
          <span className="font-mono font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {formatDisplayCurrency(point.income, hideValues)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2.5 shrink-0 rounded-full bg-rose-600"
              aria-hidden="true"
            />
            Despesas
          </span>
          <span className="font-mono font-semibold text-rose-600 tabular-nums dark:text-rose-400">
            {formatDisplayCurrency(point.expense, hideValues)}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-border/80 pt-1.5">
        <span className="font-medium text-muted-foreground">Resultado líquido</span>
        <span
          className={cn(
            "font-mono font-semibold tabular-nums",
            resultPositive
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400",
          )}
        >
          {formatDisplayCurrency(point.result, hideValues)}
        </span>
      </div>
    </div>
  );
}

export function DashboardMonthlyFlowChart({
  monthlyFlow,
  monthlyResult,
  hideValues,
}: DashboardMonthlyFlowChartProps) {
  const chartData: MonthlyFlowChartPoint[] = monthlyFlow.map((item) => ({
    ...item,
    shortLabel: formatMonthShortLabel(item.year, item.month),
    fullLabel: formatCompetenceLabel(item.year, item.month),
  }));

  const hasAnyMovement = chartData.some(
    (item) => item.income > 0 || item.expense > 0,
  );

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle>
            <h3>Fluxo Mensal</h3>
          </CardTitle>
          <CardDescription>
            Comparativo de receitas e despesas confirmadas nos últimos{" "}
            {monthlyFlow.length} meses.
          </CardDescription>
        </div>
        <CardAction>
          <Badge
            variant={monthlyResult >= 0 ? "success" : "destructive"}
            className="tabular-nums"
          >
            Resultado:{" "}
            {formatDisplayCurrency(monthlyResult, hideValues)}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        {!hasAnyMovement ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 p-6 text-center">
            <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <BarChart3 className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">
              Sem movimentações confirmadas no período
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Quando houver receitas ou despesas confirmadas nos últimos{" "}
              {monthlyFlow.length} meses, a evolução mensal aparecerá aqui.
            </p>
          </div>
        ) : (
          <ChartContainer
            config={monthlyFlowChartConfig}
            className="h-[240px] w-full sm:h-[270px]"
          >
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="shortLabel"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(value: number) => {
                  if (hideValues) return "•••";
                  if (Math.abs(value) >= 1000) {
                    return `R$${Math.round(value / 1000)}k`;
                  }
                  return `R$${Math.round(value)}`;
                }}
              />
              <ChartTooltip
                content={<MonthlyFlowTooltipContent hideValues={hideValues} />}
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar
                dataKey="income"
                fill="var(--color-income)"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="expense"
                fill="var(--color-expense)"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
