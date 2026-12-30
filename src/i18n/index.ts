import { arDictionary } from './dictionaries/ar';
import { enDictionary } from './dictionaries/en';
import type { AdminDictionary, AdminDirection, AdminLocale } from './types';

export const ADMIN_LOCALES: readonly AdminLocale[] = ['en', 'ar'] as const;
export const DEFAULT_ADMIN_LOCALE: AdminLocale = 'en';
export const ADMIN_LOCALE_STORAGE_KEY = 'smartmed_admin_locale';
export const ADMIN_LOCALE_COOKIE_NAME = 'smartmed_admin_locale';

const DICTIONARIES: Readonly<Record<AdminLocale, AdminDictionary>> = {
  en: enDictionary,
  ar: arDictionary,
};

export function isAdminLocale(value: string | null | undefined): value is AdminLocale {
  return value === 'en' || value === 'ar';
}

export function getAdminDirection(locale: AdminLocale): AdminDirection {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

export function getAdminDictionary(locale: AdminLocale): AdminDictionary {
  return DICTIONARIES[locale];
}

export type { AdminDictionary, AdminDirection, AdminLocale } from './types';
