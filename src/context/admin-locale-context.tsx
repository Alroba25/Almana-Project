'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ADMIN_LOCALE_COOKIE_NAME,
  ADMIN_LOCALE_STORAGE_KEY,
  DEFAULT_ADMIN_LOCALE,
  getAdminDictionary,
  getAdminDirection,
  type AdminDictionary,
  type AdminDirection,
  type AdminLocale,
} from '@/i18n';

interface AdminLocaleContextValue {
  readonly locale: AdminLocale;
  readonly dir: AdminDirection;
  readonly t: AdminDictionary;
  readonly setLocale: (nextLocale: AdminLocale) => void;
  readonly toggleLocale: () => void;
}

const AdminLocaleContext = createContext<AdminLocaleContextValue | null>(null);

function persistLocalePreference(locale: AdminLocale): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ADMIN_LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage restrictions
    }
  }
  if (typeof document !== 'undefined') {
    document.cookie = `${ADMIN_LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = locale;
    document.documentElement.dir = getAdminDirection(locale);
  }
}

interface AdminLocaleProviderProps {
  initialLocale?: AdminLocale;
  children: ReactNode;
}

export function AdminLocaleProvider({
  initialLocale = DEFAULT_ADMIN_LOCALE,
  children,
}: AdminLocaleProviderProps) {
  const [locale, setLocaleState] = useState<AdminLocale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = getAdminDirection(locale);
  }, [locale]);

  const setLocale = useCallback((nextLocale: AdminLocale) => {
    setLocaleState(nextLocale);
    persistLocalePreference(nextLocale);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: AdminLocale = prev === 'en' ? 'ar' : 'en';
      persistLocalePreference(next);
      return next;
    });
  }, []);

  const value = useMemo<AdminLocaleContextValue>(
    () => ({
      locale,
      dir: getAdminDirection(locale),
      t: getAdminDictionary(locale),
      setLocale,
      toggleLocale,
    }),
    [locale, setLocale, toggleLocale]
  );

  return (
    <AdminLocaleContext.Provider value={value}>
      {children}
    </AdminLocaleContext.Provider>
  );
}

export function useAdminLocale(): AdminLocaleContextValue {
  const ctx = useContext(AdminLocaleContext);
  if (!ctx) {
    throw new Error('useAdminLocale must be used within an AdminLocaleProvider.');
  }
  return ctx;
}
