"use client";

import {
  AnimatedMetricNumber,
  type AnimatedMetricNumberProps,
  type MetricNumberFormat,
} from "@/components/ui/animated-metric-number";
import { cn } from "@/lib/utils";

export type AccountMetricTone = "neutral" | "positive" | "negative" | "warning";

interface AccountMetricCardProps {
  label: string;
  value: number | string;
  valueFormat?: MetricNumberFormat;
  hideValue?: boolean;
  secondaryValue?: string;
  secondaryNumber?: AnimatedMetricNumberProps;
  tone?: AccountMetricTone;
  surface?: "subtle" | "card";
  className?: string;
}

const TONE_VALUE_CLASSES: Record<AccountMetricTone, string> = {
  neutral: "text-foreground",
  positive: "text-emerald-600 dark:text-emerald-400",
  negative: "text-rose-600 dark:text-rose-400",
  warning: "text-amber-600 dark:text-amber-400",
};

/**
 * Cartão padronizado de métrica financeira para garantir alinhamento em linha única,
 * escala tipográfica consistente e animação numérica sincronizada nos painéis.
 */
export function AccountMetricCard({
  label,
  value,
  valueFormat = "currency",
  hideValue = false,
  secondaryValue,
  secondaryNumber,
  tone = "neutral",
  surface = "subtle",
  className,
}: AccountMetricCardProps) {
  return (
    <div
      className={cn(
        "@container flex min-w-0 flex-col justify-between gap-1.5 overflow-hidden px-3 py-2.5 sm:px-3.5 sm:py-3",
        surface === "card"
          ? "rounded-2xl border border-border bg-card shadow-xs"
          : "rounded-xl border border-border/80 bg-muted/40",
        className,
      )}
    >
      <p className="truncate text-xs font-medium text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "flex flex-wrap items-baseline gap-x-1.5 text-sm font-bold tracking-tight tabular-nums @[155px]:text-[15px] @[180px]:text-base @[210px]:text-lg",
          TONE_VALUE_CLASSES[tone],
        )}
      >
        {typeof value === "number" ? (
          <AnimatedMetricNumber
            value={value}
            format={valueFormat}
            hidden={hideValue}
          />
        ) : (
          value
        )}
        {secondaryNumber ? (
          <span className="text-xs font-medium text-muted-foreground">
            <AnimatedMetricNumber {...secondaryNumber} />
          </span>
        ) : secondaryValue ? (
          <span className="text-xs font-medium text-muted-foreground">
            {secondaryValue}
          </span>
        ) : null}
      </p>
    </div>
  );
}
