import { signal } from '@preact/signals';
import { translate, type Lang } from '@ck/shared';

const saved = (typeof localStorage !== 'undefined' && localStorage.getItem('ck.lang')) as Lang | null;
export const lang = signal<Lang>(saved === 'en' ? 'en' : 'ru');

export function setLang(l: Lang): void {
  lang.value = l;
  localStorage.setItem('ck.lang', l);
  document.documentElement.lang = l;
}

/** Перевод в текущем языке; компоненты, читающие t(), перерисуются при смене языка. */
export function t(key: string, params?: Record<string, string | number>): string {
  return translate(lang.value, key, params);
}
