'use client';

import React, { createContext, useContext, useEffect, useCallback, useSyncExternalStore } from 'react';
import { ThemePreference } from '@/types/user';

const THEME_STORAGE_KEY = 'yindra_theme';
const LEGACY_THEME_STORAGE_KEY = 'gemini_chat_theme';
const THEME_CHANGE_EVENT = 'yindra-theme-change';

export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  mounted: boolean;
  setTheme: (theme: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  resolvedTheme: 'light',
  mounted: false,
  setTheme: () => {},
});

function isValidTheme(val: unknown): val is ThemePreference {
  return val === 'light' || val === 'dark' || val === 'system';
}

function emptySubscribe() {
  return () => {};
}

function subscribeThemeStore(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
    mq.removeEventListener('change', callback);
  };
}

function readStoredTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidTheme(saved)) return saved;
    const legacy = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacy === 'dark' || legacy === 'light') return legacy;
  } catch {
    // Safe fallback
  }
  return 'system';
}

function getThemeServerSnapshot(): ThemePreference {
  return 'system';
}

function getResolvedSnapshot(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  const pref = readStoredTheme();
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref;
}

function getResolvedServerSnapshot(): ResolvedTheme {
  return 'light';
}

function applyThemeToDocument(nextResolved: ResolvedTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', nextResolved === 'dark');
  root.style.colorScheme = nextResolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const theme = useSyncExternalStore(
    subscribeThemeStore,
    readStoredTheme,
    getThemeServerSnapshot
  );

  const resolvedTheme = useSyncExternalStore(
    subscribeThemeStore,
    getResolvedSnapshot,
    getResolvedServerSnapshot
  );

  // Sync DOM root class & migrate legacy key strictly on client
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (!isValidTheme(saved)) {
        const legacy = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
        if (legacy === 'dark' || legacy === 'light') {
          localStorage.setItem(THEME_STORAGE_KEY, legacy);
        }
      }
    } catch {
      // Ignore storage errors
    }
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  const setTheme = useCallback((nextTheme: ThemePreference) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      if (nextTheme === 'system') {
        localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
      } else {
        localStorage.setItem(LEGACY_THEME_STORAGE_KEY, nextTheme);
      }
    } catch {
      // Safe fallback
    }

    const nextResolved: ResolvedTheme =
      nextTheme === 'system'
        ? typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : nextTheme;

    applyThemeToDocument(nextResolved);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, mounted, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
