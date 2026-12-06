import type { APIRoute } from 'astro';
import { asset, t } from '../i18n';
import { SITE } from '../data/site';

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify(
      {
        name: t('ru', 'site.name'),
        short_name: t('ru', 'site.name'),
        description: t('ru', 'site.description'),
        lang: 'ru',
        start_url: asset('/'),
        scope: asset('/'),
        display: 'standalone',
        background_color: '#e9dbb8',
        theme_color: SITE.themeColor,
        icons: [
          { src: asset('/icon-192.png'), sizes: '192x192', type: 'image/png' },
          { src: asset('/icon-512.png'), sizes: '512x512', type: 'image/png' },
          { src: asset('/favicon.svg'), sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      null,
      2,
    ),
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
