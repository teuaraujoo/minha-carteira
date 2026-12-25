"use client";

import { createElement } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface IconPickerOption {
  key: string;
  label: string;
  icon: LucideIcon;
}

interface IconPickerProps {
  options: readonly IconPickerOption[];
  value: string;
  onChange: (key: string) => void;
  label: string;
  disabled?: boolean;
}

export function IconPicker({
  options,
  value,
  onChange,
  label,
  disabled = false,
}: IconPickerProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid max-h-32 grid-cols-5 gap-2 overflow-y-auto p-0.5 sm:max-h-48 sm:grid-cols-7"
    >
      {options.map((option) => {
        const selected = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.key)}
            aria-label={option.label}
            aria-pressed={selected}
            title={option.label}
            className={cn(
              "flex h-10 cursor-pointer items-center justify-center rounded-xl border transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "disabled:cursor-not-allowed disabled:opacity-50",
              selected
                ? "border-primary bg-primary/12 text-primary shadow-xs"
                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {createElement(option.icon, {
              className: "size-4",
              "aria-hidden": true,
            })}
          </button>
        );
      })}
    </div>
  );
}
