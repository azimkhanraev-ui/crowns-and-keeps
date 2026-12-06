import { signal } from '@preact/signals';
import { translate, type Lang } from '@ck/shared';

const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null;
const saved = (typeof localStorage !== 'undefined' && localStorage.getItem('ck.lang')) as Lang | null;
// Явный ?lang= (ссылка с сайта) важнее сохранённого выбора
export const lang = signal<Lang>((fromUrl ?? saved) === 'en' ? 'en' : 'ru');

export function setLang(l: Lang): void {
  lang.value = l;
  localStorage.setItem('ck.lang', l);
  document.documentElement.lang = l;
}

/** Перевод в текущем языке; компоненты, читающие t(), перерисуются при смене языка. */
export function t(key: string, params?: Record<string, string | number>): string {
  return translate(lang.value, key, params);
}
