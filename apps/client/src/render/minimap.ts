import { T, cornerH, type GameMap } from '@ck/shared';
import { terrainColor } from './palette';

/** Подложка миникарты: цвет местности с отмывкой рельефа (один раз на партию) */
export function minimapBase(m: GameMap, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const img = g.createImageData(px, px);
  const k = m.size / px;
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const tx = Math.min(m.size - 1, Math.floor(x * k));
      const ty = Math.min(m.size - 1, Math.floor(y * k));
      const i = ty * m.size + tx;
      const t = m.terrain[i]!;
      let [r, gg, b] =
        t === T.water || t === T.river || t === T.ford ? [0.24, 0.45, 0.58] : terrainColor(m.climate, t);
      if (t === T.bridge) [r, gg, b] = [0.55, 0.4, 0.22];
      if (m.deposit[i]) [r, gg, b] = m.deposit[i] === 1 ? [0.78, 0.76, 0.7] : [0.45, 0.3, 0.26];
      if (m.trees[i]! >= 2) [r, gg, b] = [r * 0.72, gg * 0.78, b * 0.7];
      // Отмывка: освещение с северо-запада
      const shade = (cornerH(m, tx, ty) - cornerH(m, tx + 1, ty + 1)) / 256;
      const s = Math.max(0.6, Math.min(1.35, 1 + shade * 0.35));
      const o = (y * px + x) * 4;
      img.data[o] = Math.min(255, r * 255 * s);
      img.data[o + 1] = Math.min(255, gg * 255 * s);
      img.data[o + 2] = Math.min(255, b * 255 * s);
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}
