"use client";

export type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "hrd_theme";

export function getStoredTheme(): ThemePreference {
  if (typeof window === "undefined") return "light";
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === "dark" || raw === "light" || raw === "system") {
    return raw;
  }
  return "light";
}

export function resolveIsDark(pref: ThemePreference): boolean {
  if (pref === "dark") return true;
  if (pref === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(pref: ThemePreference): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, pref);
  const isDark = resolveIsDark(pref);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.dataset.theme = pref;
}
