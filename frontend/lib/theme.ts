"use client";

import { useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "mc-theme";
const THEME_CHANGE_EVENT = "mc-theme-change";
const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export function readThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (value === "light" || value === "dark") {
      return value;
    }
    return "system";
  } catch {
    return "system";
  }
}

export function readSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) {
    return "light";
  }
  return window.matchMedia(DARK_MEDIA_QUERY).matches ? "dark" : "light";
}

export function resolveThemeScheme(
  preference: ThemePreference = readThemePreference(),
): ResolvedTheme {
  if (preference === "light" || preference === "dark") {
    return preference;
  }
  return readSystemTheme();
}

export function applyResolvedThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.classList.toggle("light", resolved === "light");

  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute("content", resolved);
  }

  const themeColor = resolved === "dark" ? "#07111E" : "#F8FAFC";
  document.querySelectorAll('meta[name="theme-color"]').forEach((element) => {
    element.setAttribute("content", themeColor);
  });
}

export function syncDocumentThemeFromPreference(): ResolvedTheme {
  const resolved = resolveThemeScheme();
  applyResolvedThemeToDocument(resolved);
  return resolved;
}

export function setThemePreference(nextPreference: ThemePreference): void {
  if (typeof window === "undefined") return;
  try {
    if (nextPreference === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextPreference);
    }
  } catch {
    // Mantém a troca visual ativa na sessão mesmo sem armazenamento persistente.
  }

  const resolved = resolveThemeScheme(nextPreference);
  applyResolvedThemeToDocument(resolved);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function toggleResolvedTheme(): void {
  const current = resolveThemeScheme();
  setThemePreference(current === "dark" ? "light" : "dark");
}

function subscribeThemeStore(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      syncDocumentThemeFromPreference();
      onChange();
    }
  };

  const handleMediaChange = () => {
    if (readThemePreference() === "system") {
      syncDocumentThemeFromPreference();
      onChange();
    }
  };

  const mediaQuery = window.matchMedia
    ? window.matchMedia(DARK_MEDIA_QUERY)
    : null;

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  mediaQuery?.addEventListener("change", handleMediaChange);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    mediaQuery?.removeEventListener("change", handleMediaChange);
  };
}

export function useThemePreference(): {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setThemePreference: (next: ThemePreference) => void;
  toggleTheme: () => void;
} {
  const preference = useSyncExternalStore<ThemePreference>(
    subscribeThemeStore,
    readThemePreference,
    () => "system",
  );
  const resolvedTheme = useSyncExternalStore<ResolvedTheme>(
    subscribeThemeStore,
    () => resolveThemeScheme(readThemePreference()),
    () => "light",
  );

  return {
    preference,
    resolvedTheme,
    setThemePreference,
    toggleTheme: toggleResolvedTheme,
  };
}
