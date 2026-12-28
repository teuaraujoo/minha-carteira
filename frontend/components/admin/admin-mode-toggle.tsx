"use client";

import { ShieldCheck, Wallet } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface AdminModeToggleProps {
  isAdminMode: boolean;
  onToggle: () => void;
  collapsed?: boolean;
  className?: string;
}

export function AdminModeToggle({
  isAdminMode,
  onToggle,
  collapsed = false,
  className,
}: AdminModeToggleProps) {
  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              role="switch"
              aria-checked={isAdminMode}
              aria-label={
                isAdminMode
                  ? "Modo Admin ativo. Alternar para Modo Carteira"
                  : "Modo Carteira ativo. Alternar para Modo Admin"
              }
              onClick={onToggle}
              className={cn(
                "mx-auto flex size-10 cursor-pointer items-center justify-center rounded-lg border transition-colors outline-none",
                "focus-visible:ring-2 focus-visible:ring-sidebar-ring motion-reduce:transition-none",
                isAdminMode
                  ? "border-primary/40 bg-primary text-primary-foreground shadow-xs"
                  : "border-sidebar-border bg-muted/60 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                className,
              )}
            >
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            </button>
          }
        />
        <TooltipContent side="right">
          {isAdminMode ? "Voltar para Carteira" : "Entrar no Modo Admin"}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isAdminMode}
      aria-label="Alternar entre Modo Carteira e Modo Admin"
      onClick={onToggle}
      className={cn(
        "grid w-full cursor-pointer grid-cols-2 items-center gap-1 rounded-xl border border-sidebar-border bg-muted/50 p-1 text-xs font-medium transition-colors outline-none",
        "focus-visible:ring-2 focus-visible:ring-sidebar-ring motion-reduce:transition-none",
        className,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-all motion-reduce:transition-none",
          !isAdminMode
            ? "bg-card text-foreground shadow-xs"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Wallet className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Carteira</span>
      </span>

      <span
        className={cn(
          "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-all motion-reduce:transition-none",
          isAdminMode
            ? "bg-primary text-primary-foreground shadow-xs"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Admin</span>
      </span>
    </button>
  );
}
