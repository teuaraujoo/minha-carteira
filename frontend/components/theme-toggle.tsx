"use client";

import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  syncDocumentThemeFromPreference,
  useThemePreference,
} from "@/lib/theme";

export function ThemeToggle() {
  const { toggleTheme } = useThemePreference();

  useEffect(() => {
    syncDocumentThemeFromPreference();
  }, []);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={toggleTheme}
      aria-label="Alternar tema claro e escuro"
      title="Alternar tema"
      className="size-11 text-muted-foreground hover:text-foreground md:size-8"
    >
      <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      <Moon className="block size-4 dark:hidden" aria-hidden="true" />
    </Button>
  );
}
