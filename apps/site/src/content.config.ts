import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Новости: src/content/news/<lang>/<slug>.md */
const news = defineCollection({
  loader: glob({ pattern: '*/*.md', base: './src/content/news' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
  }),
});

/** Журнал изменений — единственный источник: CHANGELOG.md в корне репозитория. */
const changelog = defineCollection({
  loader: glob({ pattern: 'CHANGELOG.md', base: '../..' }),
});

export const collections = { news, changelog };
