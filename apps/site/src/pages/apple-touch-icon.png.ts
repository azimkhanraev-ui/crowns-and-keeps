import type { APIRoute } from 'astro';
import { iconSvg, svgToPng } from '../lib/png';

export const GET: APIRoute = async () =>
  new Response(await svgToPng(iconSvg(180), 180, 180), { headers: { 'Content-Type': 'image/png' } });
