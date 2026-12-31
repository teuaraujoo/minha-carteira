"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Barra discreta de progresso no topo da viewport durante navegações entre rotas,
 * oferecendo retorno visual imediato tanto no toque em celulares quanto em cliques no desktop.
 */
export function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentRouteKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const activeRef = useRef(false);
  const trickleTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastRouteKeyRef = useRef(currentRouteKey);

  const clearTimers = () => {
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => {
    const startNavigation = () => {
      clearTimers();
      activeRef.current = true;
      setVisible(true);
      setProgress(22);

      trickleTimerRef.current = window.setInterval(() => {
        setProgress((prev) => {
          if (prev >= 86) return prev;
          const step = Math.max(2, (88 - prev) * 0.18);
          return Math.min(86, prev + step);
        });
      }, 180);

      // Segurança caso uma navegação seja cancelada ou permaneça na mesma rota.
      safetyTimerRef.current = window.setTimeout(() => {
        clearTimers();
        activeRef.current = false;
        setProgress(100);
        hideTimerRef.current = window.setTimeout(() => {
          setVisible(false);
          setProgress(0);
        }, 200);
      }, 8000);
    };

    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let destination: URL;
      try {
        destination = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (destination.origin !== window.location.origin) return;
      if (destination.pathname.startsWith("/api/")) return;

      const nextKey = `${destination.pathname}${destination.search}`;
      const currentKey = `${window.location.pathname}${window.location.search}`;
      if (nextKey === currentKey) return;

      startNavigation();
    };

    const handlePopState = () => {
      startNavigation();
    };

    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("popstate", handlePopState);
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (lastRouteKeyRef.current === currentRouteKey) {
      return;
    }
    lastRouteKeyRef.current = currentRouteKey;

    if (!activeRef.current) {
      return;
    }

    clearTimers();
    activeRef.current = false;

    const completeTimer = window.setTimeout(() => {
      setProgress(100);
      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
    }, 0);

    return () => window.clearTimeout(completeTimer);
  }, [currentRouteKey]);

  if (!visible) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[110] h-[2.5px] overflow-hidden bg-transparent"
    >
      <div
        className={cn(
          "h-full bg-accent shadow-[0_0_10px_rgba(0,199,196,0.65)] transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none",
          progress >= 100 ? "opacity-0" : "opacity-100",
        )}
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
