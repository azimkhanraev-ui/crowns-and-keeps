import type { APIRoute, GetStaticPaths } from 'astro';
import { iconSvg, svgToPng } from '../lib/png';

export const getStaticPaths = (() => [
  { params: { size: '192' } },
  { params: { size: '512' } },
]) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const size = Number(params.size);
  return new Response(await svgToPng(iconSvg(size), size, size), {
    headers: { 'Content-Type': 'image/png' },
  });
};
