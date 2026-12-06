import sharp from 'sharp';
import { armsToSvg, type CoatOfArms } from '@ck/shared';

/** Герб игры — основа favicon, иконок приложения и OG-картинок. */
export const GAME_ARMS: CoatOfArms = {
  field: 'gules',
  second: 'or',
  division: 'chief',
  charge: 'crown',
  chargeTincture: 'or',
};

export async function svgToPng(svg: string, width: number, height: number): Promise<ArrayBuffer> {
  const buf = await sharp(Buffer.from(svg)).resize(width, height).png({ compressionLevel: 9 }).toBuffer();
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

/** Квадратная иконка: герб на пергаментном круге. */
export function iconSvg(size: number, padding = 0.1): string {
  const inner = armsToSvg(GAME_ARMS, 'icon');
  const pad = size * padding;
  const w = size - pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#f1e3c2"/>
<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - size * 0.025}" fill="none" stroke="#8e1b1b" stroke-width="${size * 0.03}"/>
${inner.replace('<svg ', `<svg x="${pad + w * 0.1}" y="${pad + w * 0.05}" width="${w * 0.8}" height="${w * 0.88}" `)}
</svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
}

/** Переносит текст по словам (приблизительно по числу символов). */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    if ((cur + ' ' + w).trim().length > max) {
      lines.push(cur.trim());
      cur = w;
    } else cur += ' ' + w;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

/** OpenGraph-картинка 1200×630. */
export function ogSvg(title: string, subtitle: string): string {
  const arms = armsToSvg(GAME_ARMS, 'og').replace('<svg ', '<svg x="90" y="140" width="320" height="352" ');
  const sub = wrap(subtitle, 30)
    .slice(0, 4)
    .map((l, i) => `<tspan x="470" dy="${i === 0 ? 0 : 44}">${escapeXml(l)}</tspan>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs>
  <radialGradient id="bg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fbf1d9"/><stop offset="1" stop-color="#d9c193"/></radialGradient>
</defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<rect x="24" y="24" width="1152" height="582" fill="none" stroke="#8e1b1b" stroke-width="4"/>
<rect x="36" y="36" width="1128" height="558" fill="none" stroke="#a68a5b" stroke-width="1.5"/>
${arms}
<text x="470" y="250" font-family="EB Garamond, Georgia, DejaVu Serif, serif" font-size="60" font-weight="700" fill="#2a1d10">${escapeXml(title)}</text>
<path d="M470 285 H1100" stroke="#a67a12" stroke-width="2"/>
<text x="470" y="345" font-family="EB Garamond, Georgia, DejaVu Serif, serif" font-size="34" fill="#5a4128">${sub}</text>
</svg>`;
}
