import { ru } from './ru';
import { en } from './en';

export type Lang = 'ru' | 'en';
export const LANGS: readonly Lang[] = ['ru', 'en'];
export const DICTS: Record<Lang, Record<string, string>> = { ru, en };

/** Перевод ключа с подстановкой {param}. Неизвестный ключ возвращается как есть (видно при отладке). */
export function translate(lang: Lang, key: string, params?: Record<string, string | number>): string {
  const template = DICTS[lang][key] ?? DICTS.ru[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    params[name] !== undefined ? String(params[name]) : m,
  );
}
