import type { APIRoute } from 'astro';
import { iconSvg, svgToPng } from '../lib/png';

export const GET: APIRoute = async () =>
  new Response(await svgToPng(iconSvg(256, 0.02), 32, 32), { headers: { 'Content-Type': 'image/png' } });
