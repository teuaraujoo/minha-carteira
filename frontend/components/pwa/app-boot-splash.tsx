"use client";

import { useEffect, useState } from "react";

import { AppLoadingScreen } from "@/components/ui/app-loading-screen";
import { cn } from "@/lib/utils";

type SplashPhase = "visible" | "fading" | "hidden";

/**
 * Overlay de abertura renderizado já no HTML inicial para evitar tela em branco
 * durante a hidratação inicial no celular (PWA/navegador) e no desktop.
 * Mantém estado inicial idêntico no SSR e no primeiro render do cliente (sem hydration mismatch).
 */
export function AppBootSplash() {
  const [phase, setPhase] = useState<SplashPhase>("visible");

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isOffline =
      typeof navigator !== "undefined" && navigator.onLine === false;

    if (prefersReducedMotion || isOffline) {
      const immediateTimer = window.setTimeout(() => {
        setPhase("hidden");
      }, 0);
      return () => window.clearTimeout(immediateTimer);
    }

    let fadeTimer = 0;
    let unmountTimer = 0;

    const rafId = window.requestAnimationFrame(() => {
      fadeTimer = window.setTimeout(() => {
        setPhase("fading");
        unmountTimer = window.setTimeout(() => {
          setPhase("hidden");
        }, 260);
      }, 160);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, []);

  if (phase === "hidden") {
    return null;
  }

  return (
    <div
      data-slot="app-boot-splash"
      aria-hidden={phase === "fading"}
      className={cn(
        "fixed inset-0 z-[120] transition-opacity duration-250 ease-out",
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <AppLoadingScreen
        variant="fullscreen"
        message="Carregando sua carteira..."
      />
    </div>
  );
}
