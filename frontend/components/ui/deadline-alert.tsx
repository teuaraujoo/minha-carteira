"use client";

import { AlertTriangle, Clock } from "lucide-react";
import type { DeadlineAlertInfo, DeadlineAlertSeverity } from "@/lib/deadline-alert";
import { cn } from "@/lib/utils";

const SEVERITY_STYLES: Record<
  DeadlineAlertSeverity,
  { container: string; icon: string }
> = {
  red: {
    container:
      "border-red-500/40 bg-red-500/12 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300",
    icon: "text-red-600 dark:text-red-400",
  },
  orange: {
    container:
      "border-orange-500/40 bg-orange-500/12 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300",
    icon: "text-orange-600 dark:text-orange-400",
  },
  yellow: {
    container:
      "border-yellow-500/45 bg-yellow-400/15 text-yellow-800 dark:border-yellow-400/35 dark:bg-yellow-400/12 dark:text-yellow-300",
    icon: "text-yellow-700 dark:text-yellow-300",
  },
};

interface DeadlineAlertProps {
  alert: DeadlineAlertInfo | null;
  variant?: "compact" | "banner";
  className?: string;
}

export function DeadlineAlert({
  alert,
  variant = "compact",
  className,
}: DeadlineAlertProps) {
  if (!alert) return null;

  const styles = SEVERITY_STYLES[alert.severity];
  const Icon = alert.severity === "red" ? AlertTriangle : Clock;

  if (variant === "banner") {
    return (
      <div
        role="status"
        className={cn(
          "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
          styles.container,
          className,
        )}
      >
        <Icon className={cn("mt-0.5 size-4 shrink-0", styles.icon)} aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold leading-snug">{alert.title}</p>
          <p className="text-xs leading-relaxed opacity-90">{alert.description}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium",
        styles.container,
        className,
      )}
    >
      <Icon className={cn("size-3.5 shrink-0", styles.icon)} aria-hidden="true" />
      <span className="truncate">{alert.shortLabel}</span>
    </div>
  );
}
