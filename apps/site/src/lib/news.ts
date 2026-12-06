import { getCollection, type CollectionEntry } from 'astro:content';
import type { Locale } from '../i18n';

export type NewsEntry = CollectionEntry<'news'>;

/** Слаг новости без языкового префикса: "ru/site-launch" → "site-launch". */
export const newsSlug = (e: NewsEntry) => e.id.split('/').slice(1).join('/');

/** Новости языка, новые сверху. */
export async function newsFor(lang: Locale): Promise<NewsEntry[]> {
  const all = await getCollection('news', (e) => e.id.startsWith(`${lang}/`));
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function formatDate(d: Date, lang: Locale): string {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
