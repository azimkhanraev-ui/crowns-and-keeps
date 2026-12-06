import type { APIRoute, GetStaticPaths } from 'astro';
import { LOCALES, t, type Locale } from '../../i18n';
import { ogSvg, svgToPng } from '../../lib/png';

export const getStaticPaths = (() => LOCALES.map((lang) => ({ params: { lang } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as Locale;
  const png = await svgToPng(ogSvg(t(lang, 'site.name'), t(lang, 'site.tagline')), 1200, 630);
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
