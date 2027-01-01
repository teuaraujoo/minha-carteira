"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Moon, Sun } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { useThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Controles interativos do cabeçalho das páginas jurídicas (voltar e alternar tema).
 */
export function LegalPageControls() {
  const router = useRouter();
  const { resolvedTheme, setThemePreference } = useThemePreference();
  const isDark = resolvedTheme === "dark";

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/");
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setThemePreference(isDark ? "light" : "dark")}
        aria-label={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
        title={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
        className={cn(
          buttonVariants({ variant: "outline", size: "icon-sm" }),
          "shrink-0",
        )}
      >
        {isDark ? (
          <Sun className="size-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="size-4 text-[#015363]" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        onClick={handleBack}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "gap-1.5",
        )}
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <span>Voltar</span>
      </button>
    </div>
  );
}
