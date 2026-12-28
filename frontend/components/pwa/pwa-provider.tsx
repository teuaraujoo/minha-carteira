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

export type PwaInstallOutcome = "accepted" | "dismissed" | "unavailable";

interface PwaInstallContextValue {
  isInstalled: boolean;
  canPromptInstall: boolean;
  isIosSafari: boolean;
  isInstalling: boolean;
  promptInstall: () => Promise<PwaInstallOutcome>;
}

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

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

function readIsIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  if (!isIosDevice) return false;
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isSafari;
}

function subscribeNoop(): () => void {
  return () => {};
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);

  const isInstalled = useSyncExternalStore(
    subscribeStandalone,
    readIsStandalone,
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

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalling(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<PwaInstallOutcome> => {
    if (!deferredPrompt || isInstalling) {
      return "unavailable";
    }

    setIsInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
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
      isIosSafari: false,
      isInstalling: false,
      promptInstall: async () => "unavailable",
    };
  }
  return context;
}
