"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { GroupContributionsResponseDto } from "@/services/groups.service";

const chartConfig = {
  cumulativeAmount: {
    label: "Acumulado",
    color: "#00C7C4",
  },
  totalAmount: {
    label: "Aporte no dia",
    color: "#015363",
  },
};

export function GroupContributionsChart({
  series,
}: {
  series: GroupContributionsResponseDto["series"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Evolução das Contribuições</CardTitle>
        <CardDescription>
          Histórico acumulado dos aportes realizados pelos participantes do grupo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {series.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            Nenhuma contribuição registrada ainda para exibir no gráfico.
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="h-64 w-full">
            <AreaChart data={series} margin={{ left: 12, right: 12, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: string) => {
                  const [, m, d] = value.split("-");
                  return d && m ? `${d}/${m}` : value;
                }}
              />
              <YAxis
                domain={[0, "auto"]}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val: number) => formatCurrencyBRL(val)}
                width={90}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatCurrencyBRL(Number(value))}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="cumulativeAmount"
                stroke="#00C7C4"
                fill="#00C7C4"
                fillOpacity={0.2}
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
