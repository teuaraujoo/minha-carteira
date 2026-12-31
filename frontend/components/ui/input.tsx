import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const TEMPORAL_INPUT_TYPES = new Set([
  "date",
  "time",
  "datetime-local",
  "month",
]);

function Input({ className, type, ...props }: ComponentProps<"input">) {
  const isTemporalInput =
    typeof type === "string" && TEMPORAL_INPUT_TYPES.has(type);

  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        isTemporalInput ? "mc-date-input" : "flex py-2",
        "h-10 w-full max-w-full min-w-0 rounded-xl border border-input bg-background px-3.5 text-base text-foreground shadow-xs transition-[color,box-shadow,border-color] outline-none md:text-sm",
        isTemporalInput && "appearance-none overflow-hidden text-left",
        "placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
        "aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/25",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
