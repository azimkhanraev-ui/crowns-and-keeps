import { Feature, Relief, TERRAINS, UNKNOWN, decodeBits, type PlayerView } from '@ck/shared';
import { HEX_W, ROW_H, HEX_R } from './hexLayout';

function rgb(c: number, f = 1): string {
  return `rgb(${Math.round(((c >> 16) & 255) * f)},${Math.round(((c >> 8) & 255) * f)},${Math.round((c & 255) * f)})`;
}

/** Миникарта на Canvas 2D: местность, туман, юниты и рамка видимой области. */
export class Minimap {
  private base = document.createElement('canvas');
  private scale = 1;

  constructor(private canvas: HTMLCanvasElement) {}

  /** Размер пикселя тайла под заданную ширину. */
  layout(view: PlayerView, maxW: number, maxH: number): void {
    const { width: W, height: H } = view.map;
    this.scale = Math.max(1, Math.min(maxW / (W + 0.5), maxH / (H * 0.866 + 0.5)));
    const cw = Math.ceil((W + 0.5) * this.scale);
    const ch = Math.ceil((H * 0.866 + 0.5) * this.scale);
    this.canvas.width = this.base.width = cw;
    this.canvas.height = this.base.height = ch;
  }

  drawBase(view: PlayerView): void {
    const { width: W, height: H } = view.map;
    const n = W * H;
    const explored = decodeBits(view.explored, n);
    const visible = decodeBits(view.visible, n);
    const ctx = this.base.getContext('2d') as CanvasRenderingContext2D;
    const s = this.scale;
    ctx.fillStyle = '#3b2f22';
    ctx.fillRect(0, 0, this.base.width, this.base.height);
    for (let i = 0; i < n; i++) {
      const t = view.map.terrain[i] as number;
      if (!explored[i] || t === UNKNOWN) continue;
      let c = TERRAINS[t]?.color ?? 0x888888;
      let f = 1;
      if (view.map.relief[i] === Relief.Mountains) c = 0x6e665a;
      else if (view.map.feature[i] === Feature.Forest) c = 0x3f6b2a;
      else if (view.map.relief[i] === Relief.Hills) f = 0.85;
      if (!visible[i]) f *= 0.6;
      const x = i % W;
      const y = (i - x) / W;
      ctx.fillStyle = rgb(c, f);
      ctx.fillRect(
        Math.floor((x + 0.5 * (y & 1)) * s),
        Math.floor(y * 0.866 * s),
        Math.ceil(s),
        Math.ceil(s),
      );
    }
    for (const u of view.units) {
      const x = u.tile % W;
      const y = (u.tile - x) / W;
      ctx.fillStyle = rgb(view.players[u.owner]?.color ?? 0xffffff);
      const r = Math.max(2, s);
      ctx.fillRect((x + 0.5 * (y & 1)) * s + s / 2 - r / 2, y * 0.866 * s + s / 2 - r / 2, r, r);
    }
  }

  /** Рамка видимой области (мировые координаты рендерера). */
  drawViewport(vp: { x: number; y: number; w: number; h: number }): void {
    const ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.drawImage(this.base, 0, 0);
    const k = this.scale / HEX_W;
    const ky = (this.scale * 0.866) / ROW_H;
    ctx.strokeStyle = '#f3d36b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vp.x * k, (vp.y - HEX_R + ROW_H / 2) * ky, vp.w * k, vp.h * ky);
  }

  /** Пиксель миникарты → мировые координаты рендерера. */
  toWorld(mx: number, my: number): { x: number; y: number } {
    return { x: (mx / this.scale) * HEX_W, y: (my / (this.scale * 0.866)) * ROW_H + HEX_R - ROW_H / 2 };
  }
}
