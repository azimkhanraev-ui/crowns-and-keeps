/** Геометрия pointy-top гексов для отрисовки (odd-r offset). */
export const HEX_R = 36;
export const HEX_W = Math.sqrt(3) * HEX_R;
export const ROW_H = 1.5 * HEX_R;

export function tileCenter(x: number, y: number): { x: number; y: number } {
  return { x: HEX_W * (x + 0.5 * (y & 1)) + HEX_W / 2, y: ROW_H * y + HEX_R };
}

export function indexCenter(i: number, width: number): { x: number; y: number } {
  const x = i % width;
  return tileCenter(x, (i - x) / width);
}

/** Мировые координаты → индекс тайла (или -1 вне карты). */
export function pixelToIndex(wx: number, wy: number, width: number, height: number): number {
  const px = wx - HEX_W / 2;
  const py = wy - HEX_R;
  const q = ((Math.sqrt(3) / 3) * px - py / 3) / HEX_R;
  const r = ((2 / 3) * py) / HEX_R;
  // кубическое округление
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  const y = rr;
  const x = rq + (rr - (rr & 1)) / 2;
  if (x < 0 || y < 0 || x >= width || y >= height) return -1;
  return y * width + x;
}

/** Вершины гекса с центром в (0,0). */
export function hexPoints(r = HEX_R): number[] {
  const pts: number[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 180) * (60 * k - 30);
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return pts;
}

export function worldSize(width: number, height: number): { w: number; h: number } {
  return { w: HEX_W * (width + 0.5), h: ROW_H * (height - 1) + 2 * HEX_R };
}
