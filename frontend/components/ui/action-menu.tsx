"use client";

import { createElement, useEffect, useRef, useState } from "react";
import { MoreVertical, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  title?: string;
  variant?: "default" | "destructive";
  separatorBefore?: boolean;
  /** Quando verdadeiro, exibe o item no menu apenas em telas móveis (< sm). */
  mobileOnly?: boolean;
}

interface ActionMenuProps {
  items: readonly ActionMenuItem[];
  label?: string;
  disabled?: boolean;
  align?: "left" | "right";
  className?: string;
}

export function ActionMenu({
  items,
  label = "Mais ações",
  disabled = false,
  align = "right",
  className,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  if (items.length === 0) {
    return null;
  }

  return (
    <div ref={containerRef} className={cn("relative inline-flex", className)}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((prev) => !prev)}
        className="shrink-0 cursor-pointer"
      >
        <MoreVertical className="size-4" aria-hidden="true" />
      </Button>

      {open ? (
        <div
          role="menu"
          aria-label={label}
          className={cn(
            "absolute top-full z-40 mt-1.5 min-w-52 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {items.map((item) => {
            const isDestructive = item.variant === "destructive";
            return (
              <div key={item.id} className={cn(item.mobileOnly && "sm:hidden")}>
                {item.separatorBefore ? (
                  <div role="separator" className="my-1 border-t border-border" />
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.title}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={cn(
                    "flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium outline-none transition-colors sm:min-h-9",
                    "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                    isDestructive
                      ? "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:ring-destructive/40"
                      : "text-popover-foreground hover:bg-muted focus-visible:bg-muted",
                  )}
                >
                  {item.icon
                    ? createElement(item.icon, {
                        className: "size-4 shrink-0",
                        "aria-hidden": true,
                      })
                    : null}
                  <span className="truncate">{item.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
