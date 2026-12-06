import { Graphics, Rectangle, type Renderer, type Texture } from 'pixi.js';
import {
  Feature,
  Relief,
  Terrain,
  TERRAINS,
  RESOURCES,
  createRng,
  nextFloat,
  type RngState,
} from '@ck/shared';
import { HEX_R, HEX_W, hexPoints } from './hexLayout';

/**
 * Процедурные текстуры. Каждая функция — отдельный «ассет» по id; чтобы подключить настоящую
 * графику, достаточно вернуть Texture.from(url) из соответствующего геттера.
 */

function shade(color: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((color & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

const FRAME = new Rectangle(-HEX_W / 2 - 1, -HEX_R - 1, HEX_W + 2, HEX_R * 2 + 2);
const HEX = hexPoints(HEX_R + 1);
const HEX_INNER = hexPoints(HEX_R - 0.5);

/** Точка внутри гекса (приблизительно, с отступом). */
function insidePoint(rng: RngState, pad = 8): { x: number; y: number } {
  for (;;) {
    const x = (nextFloat(rng) - 0.5) * (HEX_W - pad * 2);
    const y = (nextFloat(rng) - 0.5) * (HEX_R * 2 - pad * 2);
    if (Math.abs(x) * 0.577 + Math.abs(y) < HEX_R - pad) return { x, y };
  }
}

function drawBase(g: Graphics, color: number, rng: RngState): void {
  g.poly(HEX).fill({ color });
  // пятна для «живой» фактуры
  for (let k = 0; k < 6; k++) {
    const p = insidePoint(rng, 6);
    g.circle(p.x, p.y, 5 + nextFloat(rng) * 9).fill({
      color: shade(color, 0.9 + nextFloat(rng) * 0.2),
      alpha: 0.45,
    });
  }
}

function drawWater(g: Graphics, color: number, rng: RngState): void {
  g.poly(HEX).fill({ color });
  for (let k = 0; k < 5; k++) {
    const p = insidePoint(rng, 10);
    g.moveTo(p.x - 6, p.y)
      .quadraticCurveTo(p.x - 3, p.y - 3, p.x, p.y)
      .quadraticCurveTo(p.x + 3, p.y + 3, p.x + 6, p.y);
    g.stroke({ width: 1.2, color: 0xffffff, alpha: 0.25 });
  }
}

function drawTerrainDetail(g: Graphics, terrain: number, rng: RngState): void {
  switch (terrain) {
    case Terrain.Grassland:
      for (let k = 0; k < 10; k++) {
        const p = insidePoint(rng, 6);
        g.moveTo(p.x, p.y)
          .lineTo(p.x - 1.5, p.y - 4)
          .moveTo(p.x, p.y)
          .lineTo(p.x + 1.5, p.y - 4);
      }
      g.stroke({ width: 1, color: 0x4f6b2a, alpha: 0.6 });
      break;
    case Terrain.Plains:
      for (let k = 0; k < 8; k++) {
        const p = insidePoint(rng, 6);
        g.moveTo(p.x - 4, p.y).lineTo(p.x + 4, p.y);
      }
      g.stroke({ width: 1, color: 0x8a7a3a, alpha: 0.6 });
      break;
    case Terrain.Desert:
      for (let k = 0; k < 4; k++) {
        const p = insidePoint(rng, 10);
        g.moveTo(p.x - 8, p.y).quadraticCurveTo(p.x, p.y - 6, p.x + 8, p.y);
      }
      g.stroke({ width: 1.3, color: 0xb59a5a, alpha: 0.8 });
      break;
    case Terrain.Tundra:
      for (let k = 0; k < 7; k++) {
        const p = insidePoint(rng, 6);
        g.circle(p.x, p.y, 1.3).fill({ color: 0x6e6e58, alpha: 0.7 });
      }
      break;
    case Terrain.Snow:
      for (let k = 0; k < 5; k++) {
        const p = insidePoint(rng, 8);
        g.ellipse(p.x, p.y, 7, 3).fill({ color: 0xc9d6e0, alpha: 0.6 });
      }
      break;
  }
}

function drawHills(g: Graphics, rng: RngState, base: number): void {
  for (let k = 0; k < 3; k++) {
    const p = insidePoint(rng, 14);
    g.moveTo(p.x - 11, p.y + 4)
      .quadraticCurveTo(p.x, p.y - 12, p.x + 11, p.y + 4)
      .closePath();
    g.fill({ color: shade(base, 0.82) });
    g.moveTo(p.x - 11, p.y + 4).quadraticCurveTo(p.x, p.y - 12, p.x + 11, p.y + 4);
    g.stroke({ width: 1.2, color: 0x4a3720, alpha: 0.8 });
  }
}

function drawMountains(g: Graphics, rng: RngState): void {
  const peaks = [
    { x: -10, y: 6, h: 22 },
    { x: 8, y: 8, h: 18 },
    { x: -1, y: -4, h: 24 },
  ];
  for (const pk of peaks) {
    const x = pk.x + (nextFloat(rng) - 0.5) * 4;
    const y = pk.y + (nextFloat(rng) - 0.5) * 3;
    const h = pk.h * (0.85 + nextFloat(rng) * 0.3);
    const w = h * 0.7;
    g.poly([x - w, y + 6, x, y + 6 - h, x + w, y + 6]).fill({ color: 0x7c7468 });
    g.poly([x, y + 6 - h, x + w, y + 6, x + w * 0.2, y + 6]).fill({ color: 0x5e574d });
    g.poly([x - w * 0.3, y + 6 - h * 0.7, x, y + 6 - h, x + w * 0.3, y + 6 - h * 0.7]).fill({
      color: 0xf2f2f2,
    });
    g.poly([x - w, y + 6, x, y + 6 - h, x + w, y + 6]).stroke({ width: 1.2, color: 0x2f2a24 });
  }
}

function drawForest(g: Graphics, rng: RngState, terrain: number): void {
  const conifer = terrain === Terrain.Tundra || terrain === Terrain.Snow;
  const trees: { x: number; y: number }[] = [];
  for (let k = 0; k < 7; k++) trees.push(insidePoint(rng, 10));
  trees.sort((a, b) => a.y - b.y);
  for (const p of trees) {
    g.rect(p.x - 0.8, p.y, 1.6, 4).fill({ color: 0x4a3018 });
    if (conifer) {
      g.poly([p.x - 5, p.y + 1, p.x, p.y - 11, p.x + 5, p.y + 1])
        .fill({ color: 0x2f5233 })
        .stroke({ width: 0.8, color: 0x1b2e1d });
    } else {
      g.circle(p.x, p.y - 4, 5)
        .fill({ color: shade(0x3f6b2a, 0.9 + nextFloat(rng) * 0.25) })
        .stroke({ width: 0.8, color: 0x22381a });
    }
  }
}

function drawMarsh(g: Graphics, rng: RngState): void {
  for (let k = 0; k < 5; k++) {
    const p = insidePoint(rng, 8);
    g.ellipse(p.x, p.y, 6, 2).fill({ color: 0x4a7a8c, alpha: 0.8 });
    g.moveTo(p.x - 3, p.y)
      .lineTo(p.x - 4, p.y - 7)
      .moveTo(p.x, p.y)
      .lineTo(p.x, p.y - 8)
      .moveTo(p.x + 3, p.y)
      .lineTo(p.x + 4, p.y - 6);
  }
  g.stroke({ width: 1, color: 0x3c5a24 });
}

function drawOasis(g: Graphics): void {
  g.ellipse(0, 6, 11, 5).fill({ color: 0x4b8fb5 }).stroke({ width: 1, color: 0x2a5a73 });
  g.moveTo(-4, 4).quadraticCurveTo(-5, -6, -2, -12).stroke({ width: 2, color: 0x6b4423 });
  for (const a of [-1, -0.3, 0.4, 1.1])
    g.ellipse(-2 + a * 6, -13 + Math.abs(a) * 2, 6, 2).fill({ color: 0x3c7a2a });
}

function drawFloodplain(g: Graphics, rng: RngState): void {
  for (let k = 0; k < 4; k++) {
    const p = insidePoint(rng, 8);
    g.rect(p.x - 7, p.y - 1.5, 14, 3).fill({ color: 0x7ca04a, alpha: 0.8 });
  }
}

export class TextureBank {
  private cache = new Map<string, Texture>();
  constructor(private renderer: Renderer) {}

  private make(key: string, draw: (g: Graphics) => void, frame = FRAME): Texture {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const g = new Graphics();
    draw(g);
    const tex = this.renderer.generateTexture({ target: g, frame, resolution: 2, antialias: true });
    g.destroy();
    this.cache.set(key, tex);
    return tex;
  }

  /** Тайл местности (variant 0..2 — разнообразие рисунка). */
  tile(terrain: number, relief: number, feature: number, variant: number): Texture {
    return this.make(`tile:${terrain}:${relief}:${feature}:${variant}`, (g) => {
      const rng = createRng(`tile:${terrain}:${relief}:${feature}:${variant}`);
      const def = TERRAINS[terrain];
      const color = def?.color ?? 0x888888;
      if (def?.water) drawWater(g, color, rng);
      else {
        drawBase(g, color, rng);
        drawTerrainDetail(g, terrain, rng);
      }
      if (feature === Feature.Floodplain) drawFloodplain(g, rng);
      if (feature === Feature.Marsh) drawMarsh(g, rng);
      if (relief === Relief.Hills) drawHills(g, rng, color);
      if (relief === Relief.Mountains) drawMountains(g, rng);
      if (feature === Feature.Forest) drawForest(g, rng, terrain);
      if (feature === Feature.Oasis) drawOasis(g);
      g.poly(HEX_INNER).stroke({ width: 1, color: 0x2a1d10, alpha: 0.18 });
    });
  }

  /** «Terra incognita» — неисследованный тайл. */
  unknown(variant: number): Texture {
    return this.make(`unknown:${variant}`, (g) => {
      const rng = createRng(`unknown:${variant}`);
      g.poly(HEX).fill({ color: 0xcdb98f });
      for (let k = 0; k < 6; k++) {
        const p = insidePoint(rng, 4);
        g.circle(p.x, p.y, 6 + nextFloat(rng) * 10).fill({ color: 0xb8a272, alpha: 0.35 });
      }
    });
  }

  /** Белый гекс — для тумана, подсветки и т.п. (тонируется). */
  solidHex(): Texture {
    return this.make('solid', (g) => {
      g.poly(HEX).fill({ color: 0xffffff });
    });
  }

  resource(id: number): Texture {
    const r = RESOURCES[id];
    const frame = new Rectangle(-9, -9, 18, 18);
    return this.make(
      `res:${id}`,
      (g) => {
        g.circle(0, 0, 8).fill({ color: 0xf6ecd2 }).stroke({ width: 1.5, color: 0x3a2812 });
        g.circle(0, 0, 5).fill({ color: r?.color ?? 0x999999 });
        if (r?.kind === 'strategic') g.rect(-2, -2, 4, 4).fill({ color: 0x3a2812 });
        if (r?.kind === 'luxury') g.poly([0, -3.5, 3, 0, 0, 3.5, -3, 0]).fill({ color: 0xf6ecd2 });
      },
      frame,
    );
  }

  /** Фишка юнита: круглый жетон цвета игрока со знаком типа. */
  unit(type: string, color: number): Texture {
    const frame = new Rectangle(-16, -16, 32, 32);
    return this.make(
      `unit:${type}:${color}`,
      (g) => {
        g.circle(0, 2, 14).fill({ color: 0x000000, alpha: 0.35 });
        g.circle(0, 0, 14).fill({ color }).stroke({ width: 2.5, color: 0x1c140b });
        g.circle(0, 0, 11).stroke({ width: 1, color: 0xf3e6c4, alpha: 0.7 });
        const ink = 0xf8f0dc;
        switch (type) {
          case 'settler':
            g.poly([-7, 1, 0, -7, 7, 1]).fill({ color: ink });
            g.rect(-5, 1, 10, 7).fill({ color: ink });
            g.rect(-1.5, 4, 3, 4).fill({ color });
            break;
          case 'scout':
            g.ellipse(0, 0, 8, 4.5).fill({ color: ink });
            g.circle(0, 0, 2.6).fill({ color });
            break;
          case 'militia':
            g.moveTo(-6, 7).lineTo(6, -7).stroke({ width: 2.2, color: ink });
            g.poly([6, -7, 2, -6, 5, -3]).fill({ color: ink });
            g.moveTo(6, 7).lineTo(-6, -7).stroke({ width: 2.2, color: ink });
            g.poly([-6, -7, -2, -6, -5, -3]).fill({ color: ink });
            break;
          default:
            g.circle(0, 0, 4).fill({ color: ink });
        }
      },
      frame,
    );
  }
}

export function variantOf(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) % 3;
}
