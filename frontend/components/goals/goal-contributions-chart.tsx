"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { GoalContributionSeriesPointDto } from "@/services/goals.service";

export function GoalContributionsChart({
  series,
  accentColor = "#00C7C4",
}: {
  series: GoalContributionSeriesPointDto[];
  accentColor?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Evolução das contribuições</CardTitle>
      </CardHeader>
      <CardContent>
        {series.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Registre contribuições para visualizar a evolução desta meta.
          </p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="goalProgressFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accentColor} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) =>
                    new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                    })
                  }
                  className="text-xs"
                />
                <YAxis
                  domain={[0, "auto"]}
                  tickFormatter={(value: number) => formatCurrencyBRL(value)}
                  width={90}
                  className="text-xs"
                />
                <Tooltip
                  formatter={(value) => formatCurrencyBRL(Number(value ?? 0))}
                  labelFormatter={(label) =>
                    `Data: ${new Date(`${String(label)}T12:00:00`).toLocaleDateString("pt-BR")}`
                  }
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeAmount"
                  name="Acumulado"
                  stroke={accentColor}
                  strokeWidth={2}
                  fill="url(#goalProgressFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
