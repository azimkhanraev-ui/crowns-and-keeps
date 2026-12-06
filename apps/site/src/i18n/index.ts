import { ru } from './ru';
import { en } from './en';
import { DICTS as GAME_DICTS } from '@ck/shared';

export const LOCALES = ['ru', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'ru';
export const SITE_DICTS: Record<Locale, Record<string, string>> = { ru, en };

/**
 * Перевод. Сначала словарь сайта, затем словарь игры (названия королевств, юнитов и т.п.
 * берутся из packages/shared и не копируются руками).
 */
export function t(lang: Locale, key: string, params?: Record<string, string | number>): string {
  const s = SITE_DICTS[lang][key] ?? GAME_DICTS[lang][key] ?? SITE_DICTS.ru[key] ?? GAME_DICTS.ru[key] ?? key;
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] !== undefined ? String(params[k]) : m));
}

export function useT(lang: Locale) {
  return (key: string, params?: Record<string, string | number>) => t(lang, key, params);
}

/** Базовый путь сайта без завершающего слэша ("" или "/repo"). */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Ссылка на страницу маршрута `route` (вида "/download/") в языке lang. */
export function localeHref(lang: Locale, route: string): string {
  const r = route.startsWith('/') ? route : `/${route}`;
  return `${BASE}${lang === DEFAULT_LOCALE ? '' : `/${lang}`}${r}`;
}

/** Ссылка на файл из public/ с учётом базового пути. */
export function asset(path: string): string {
  return `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export const LOCALE_NAMES: Record<Locale, string> = { ru: 'Русский', en: 'English' };
export const OG_LOCALES: Record<Locale, string> = { ru: 'ru_RU', en: 'en_US' };
