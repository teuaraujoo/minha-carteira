"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

declare global {
  interface Window {
    __mcDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export type PwaInstallOutcome = "accepted" | "dismissed" | "unavailable";

interface PwaInstallContextValue {
  isInstalled: boolean;
  canPromptInstall: boolean;
  isIosDevice: boolean;
  isIosSafari: boolean;
  isInstalling: boolean;
  promptInstall: () => Promise<PwaInstallOutcome>;
}

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

const deferredPromptListeners = new Set<() => void>();

function notifyDeferredPromptChange(): void {
  deferredPromptListeners.forEach((listener) => listener());
}

function readDeferredPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === "undefined") return null;
  return window.__mcDeferredInstallPrompt ?? null;
}

function subscribeDeferredPrompt(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  deferredPromptListeners.add(listener);

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault();
    window.__mcDeferredInstallPrompt = event as BeforeInstallPromptEvent;
    notifyDeferredPromptChange();
  };

  const handleAppInstalled = () => {
    window.__mcDeferredInstallPrompt = null;
    notifyDeferredPromptChange();
  };

  window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  window.addEventListener("appinstalled", handleAppInstalled);

  return () => {
    deferredPromptListeners.delete(listener);
    window.removeEventListener(
      "beforeinstallprompt",
      handleBeforeInstallPrompt,
    );
    window.removeEventListener("appinstalled", handleAppInstalled);
  };
}

function readIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean(nav.standalone)
  );
}

function subscribeStandalone(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  const handleChange = () => listener();
  mediaQuery.addEventListener("change", handleChange);
  window.addEventListener("appinstalled", handleChange);
  return () => {
    mediaQuery.removeEventListener("change", handleChange);
    window.removeEventListener("appinstalled", handleChange);
  };
}

function readIsIosDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1)
  );
}

function readIsIosSafari(): boolean {
  if (!readIsIosDevice()) return false;
  const ua = window.navigator.userAgent;
  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
}

function subscribeNoop(): () => void {
  return () => {};
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [isInstalling, setIsInstalling] = useState(false);

  const deferredPrompt = useSyncExternalStore(
    subscribeDeferredPrompt,
    readDeferredPrompt,
    () => null,
  );
  const isInstalled = useSyncExternalStore(
    subscribeStandalone,
    readIsStandalone,
    () => false,
  );
  const isIosDevice = useSyncExternalStore(
    subscribeNoop,
    readIsIosDevice,
    () => false,
  );
  const isIosSafari = useSyncExternalStore(
    subscribeNoop,
    readIsIosSafari,
    () => false,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Registra o Service Worker enxuto apenas para shell offline e instalabilidade.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Falha silenciosa caso o navegador ou contexto bloqueie Service Workers.
        });
    }

    // Bloqueia gesto de pinça no iOS Safari/PWA (onde user-scalable=no pode ser ignorado),
    // mantendo rolagem com um dedo e toques rápidos intactos.
    const preventGestureZoom = (event: Event) => {
      event.preventDefault();
    };

    const preventMultiTouchPinch = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    };

    document.addEventListener("gesturestart", preventGestureZoom, {
      passive: false,
    });
    document.addEventListener("gesturechange", preventGestureZoom, {
      passive: false,
    });
    document.addEventListener("gestureend", preventGestureZoom, {
      passive: false,
    });
    document.addEventListener("touchmove", preventMultiTouchPinch, {
      passive: false,
    });

    return () => {
      document.removeEventListener("gesturestart", preventGestureZoom);
      document.removeEventListener("gesturechange", preventGestureZoom);
      document.removeEventListener("gestureend", preventGestureZoom);
      document.removeEventListener("touchmove", preventMultiTouchPinch);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<PwaInstallOutcome> => {
    const activePrompt = deferredPrompt ?? readDeferredPrompt();

    if (!activePrompt || isInstalling) {
      return "unavailable";
    }

    setIsInstalling(true);
    try {
      await activePrompt.prompt();
      const choice = await activePrompt.userChoice;
      if (typeof window !== "undefined") {
        window.__mcDeferredInstallPrompt = null;
      }
      notifyDeferredPromptChange();
      return choice.outcome;
    } catch {
      return "unavailable";
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt, isInstalling]);

  return (
    <PwaInstallContext.Provider
      value={{
        isInstalled,
        canPromptInstall: !isInstalled && deferredPrompt !== null,
        isIosDevice,
        isIosSafari,
        isInstalling,
        promptInstall,
      }}
    >
      {children}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  const context = useContext(PwaInstallContext);
  if (!context) {
    return {
      isInstalled: false,
      canPromptInstall: false,
      isIosDevice: false,
      isIosSafari: false,
      isInstalling: false,
      promptInstall: async () => "unavailable",
    };
  }
  return context;
}
