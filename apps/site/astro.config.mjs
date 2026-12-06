// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Копирует сборку клиента (apps/client/dist) в /play/app/ — браузерная версия раздаётся с сайта.
 * @returns {import('astro').AstroIntegration}
 */
function playApp() {
  return {
    name: 'ck-play-app',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const src = fileURLToPath(new URL('../client/dist/', import.meta.url));
        if (!fs.existsSync(src + 'index.html')) {
          logger.warn(
            'apps/client/dist не найден — /play/app/ не будет (сначала npm run build -w @ck/client)',
          );
          return;
        }
        fs.cpSync(src, fileURLToPath(new URL('play/app/', dir)), { recursive: true });
        logger.info('клиент скопирован в /play/app/');
      },
    },
  };
}

/**
 * SITE_URL  — полный адрес сайта (для canonical, sitemap, OpenGraph), напр. https://user.github.io
 * SITE_BASE — базовый путь: "/" для своего домена или "/repo" для project-страницы GitHub Pages
 */
const site = process.env.SITE_URL || 'http://localhost:4321';
const base = process.env.SITE_BASE || '/';

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'never' },
  i18n: {
    defaultLocale: 'ru',
    locales: ['ru', 'en'],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'ru', locales: { ru: 'ru-RU', en: 'en-US' } },
      filter: (page) => !page.includes('/404'),
    }),
    playApp(),
  ],
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
