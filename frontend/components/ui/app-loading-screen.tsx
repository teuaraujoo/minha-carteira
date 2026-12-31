import Image from "next/image";

import { cn } from "@/lib/utils";

interface AppLoadingScreenProps {
  variant?: "fullscreen" | "content";
  message?: string;
  className?: string;
}

/**
 * Tela de carregamento institucional do Minha Carteira para celular (PWA/web) e desktop.
 * Respeita o tema ativo (claro/escuro) e a preferência de redução de movimento.
 */
export function AppLoadingScreen({
  variant = "fullscreen",
  message = "Preparando sua carteira...",
  className,
}: AppLoadingScreenProps) {
  const isFullscreen = variant === "fullscreen";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "relative flex w-full flex-col items-center justify-center overflow-hidden px-6 text-center text-foreground",
        isFullscreen
          ? "min-h-dvh bg-background pt-safe pb-safe"
          : "min-h-[60dvh] rounded-2xl py-16",
        className,
      )}
    >
      {/* Halo sutil com a cor da marca */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70 dark:opacity-50"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(0, 199, 196, 0.12) 0%, transparent 56%)",
        }}
      />

      <div className="relative flex w-full max-w-xs flex-col items-center gap-4">
        <div className="flex items-center justify-center">
          <Image
            src="/logo.png"
            alt="Minha Carteira"
            width={2048}
            height={768}
            unoptimized
            priority
            className="h-auto w-44 shrink-0 object-contain dark:hidden"
          />
          <Image
            src="/logo-white.png"
            alt="Minha Carteira"
            width={2048}
            height={768}
            unoptimized
            priority
            className="hidden h-auto w-44 shrink-0 object-contain dark:block"
          />
        </div>

        <p className="text-xs text-muted-foreground">{message}</p>

        <div
          aria-hidden="true"
          className="relative h-1 w-40 overflow-hidden rounded-full bg-border"
        >
          <span className="mc-indeterminate-bar absolute inset-y-0 left-0 w-2/5 rounded-full bg-accent" />
        </div>
      </div>
    </div>
  );
}
