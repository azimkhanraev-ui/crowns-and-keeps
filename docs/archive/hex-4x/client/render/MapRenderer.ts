// Шейдеры и униформы PixiJS без new Function: иначе строгая CSP (настольная версия, сайт) оставляет карту чёрной.
import 'pixi.js/unsafe-eval';
import { Application, Container, CullerPlugin, Graphics, Rectangle, Sprite, extensions } from 'pixi.js';
import {
  NO_RESOURCE,
  UNKNOWN,
  decodeBits,
  neighborInDir,
  UNITS,
  type PlayerView,
  type Unit,
} from '@ck/shared';
import { HEX_R, HEX_W, ROW_H, hexPoints, indexCenter, pixelToIndex, worldSize } from './hexLayout';
import { TextureBank, variantOf } from './textures';

extensions.add(CullerPlugin);

const CHUNK = 12;
const MIN_ZOOM_ABS = 0.12;
const MAX_ZOOM = 2.2;
const CLICK_SLOP = 6;
const STEP_MS = 110;

export interface RendererCallbacks {
  onHover(tile: number): void;
  onClick(tile: number, button: number): void;
  onCamera(): void;
}

interface Anim {
  sprite: Sprite;
  points: { x: number; y: number }[];
  t: number;
}

/** Отрисовка гекс-карты, камера и ввод мышью/тачем. */
export class MapRenderer {
  readonly app = new Application();
  private world = new Container();
  private terrainLayer = new Container();
  private riverLayer = new Graphics();
  private resourceLayer = new Container();
  private fogLayer = new Container();
  private overlayLayer = new Graphics();
  private pathLayer = new Graphics();
  private unitLayer = new Container();
  private hoverLayer = new Graphics();
  private textures!: TextureBank;

  private width = 0;
  private height = 0;
  private terrainSprites: Sprite[] = [];
  private resourceSprites: (Sprite | null)[] = [];
  private fogSprites: Sprite[] = [];
  private unitSprites = new Map<number, Sprite>();
  private anims: Anim[] = [];
  private lastTerrainKey: string[] = [];
  private view: PlayerView | null = null;

  private pointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number; px: number; py: number } | null = null;
  private moved = false;
  private pinchDist = 0;
  private initialized = false;

  constructor(private cb: RendererCallbacks) {}

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: host,
      background: 0x1d1710,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    host.appendChild(this.app.canvas);
    this.textures = new TextureBank(this.app.renderer);
    this.world.addChild(
      this.terrainLayer,
      this.riverLayer,
      this.resourceLayer,
      this.fogLayer,
      this.overlayLayer,
      this.pathLayer,
      this.unitLayer,
      this.hoverLayer,
    );
    this.app.stage.addChild(this.world);
    this.bindInput(this.app.canvas);
    this.app.ticker.add((tk) => this.tickAnims(tk.deltaMS));
    this.app.renderer.on('resize', () => {
      this.clampCamera();
      this.cb.onCamera();
    });
    this.initialized = true;
  }

  destroy(): void {
    if (this.initialized) this.app.destroy(true, { children: true, texture: true });
  }

  // ---------------------------------------------------------------- построение

  private buildChunks(): void {
    const { width: W, height: H } = this;
    for (const layer of [this.terrainLayer, this.resourceLayer, this.fogLayer]) layer.removeChildren();
    this.terrainSprites = new Array<Sprite>(W * H);
    this.resourceSprites = new Array<Sprite | null>(W * H).fill(null);
    this.fogSprites = new Array<Sprite>(W * H);
    this.lastTerrainKey = new Array<string>(W * H).fill('');
    const solid = this.textures.solidHex();
    for (let cy = 0; cy < H; cy += CHUNK) {
      for (let cx = 0; cx < W; cx += CHUNK) {
        const area = new Rectangle(
          cx * HEX_W - HEX_W,
          cy * ROW_H - HEX_R,
          (CHUNK + 2) * HEX_W,
          (CHUNK + 1) * ROW_H + 2 * HEX_R,
        );
        const tc = new Container({ cullable: true, cullableChildren: false });
        const rc = new Container({ cullable: true, cullableChildren: false });
        const fc = new Container({ cullable: true, cullableChildren: false });
        tc.cullArea = area;
        rc.cullArea = area;
        fc.cullArea = area;
        for (let y = cy; y < Math.min(H, cy + CHUNK); y++) {
          for (let x = cx; x < Math.min(W, cx + CHUNK); x++) {
            const i = y * W + x;
            const c = indexCenter(i, W);
            const s = new Sprite();
            s.anchor.set(0.5);
            s.position.set(c.x, c.y);
            tc.addChild(s);
            this.terrainSprites[i] = s;
            const f = new Sprite(solid);
            f.anchor.set(0.5);
            f.position.set(c.x, c.y);
            f.tint = 0x140e07;
            f.alpha = 0.45;
            f.visible = false;
            fc.addChild(f);
            this.fogSprites[i] = f;
          }
        }
        this.terrainLayer.addChild(tc);
        this.resourceLayer.addChild(rc);
        this.fogLayer.addChild(fc);
      }
    }
  }

  private chunkOf(layer: Container, i: number): Container {
    const x = i % this.width;
    const y = (i - x) / this.width;
    const perRow = Math.ceil(this.width / CHUNK);
    return layer.children[Math.floor(y / CHUNK) * perRow + Math.floor(x / CHUNK)] as Container;
  }

  setView(view: PlayerView, events: { unitId?: number; path?: number[] }[] = []): void {
    const first = !this.view || this.width !== view.map.width || this.height !== view.map.height;
    this.view = view;
    this.width = view.map.width;
    this.height = view.map.height;
    if (first) this.buildChunks();
    const n = this.width * this.height;
    const explored = decodeBits(view.explored, n);
    const visible = decodeBits(view.visible, n);
    const m = view.map;

    for (let i = 0; i < n; i++) {
      const known = explored[i] === 1 && m.terrain[i] !== UNKNOWN;
      const v = variantOf(i);
      const key = known ? `${m.terrain[i]}:${m.relief[i]}:${m.feature[i]}:${v}` : `u${v}`;
      if (this.lastTerrainKey[i] !== key) {
        this.lastTerrainKey[i] = key;
        (this.terrainSprites[i] as Sprite).texture = known
          ? this.textures.tile(m.terrain[i] as number, m.relief[i] as number, m.feature[i] as number, v)
          : this.textures.unknown(v);
      }
      (this.fogSprites[i] as Sprite).visible = known && visible[i] === 0;

      const res = known ? (m.resource[i] as number) : NO_RESOURCE;
      const cur = this.resourceSprites[i];
      if (res === NO_RESOURCE) {
        if (cur) {
          cur.destroy();
          this.resourceSprites[i] = null;
        }
      } else if (!cur) {
        const c = indexCenter(i, this.width);
        const s = new Sprite(this.textures.resource(res));
        s.anchor.set(0.5);
        s.position.set(c.x + HEX_W * 0.24, c.y + HEX_R * 0.42);
        this.chunkOf(this.resourceLayer, i).addChild(s);
        this.resourceSprites[i] = s;
      }
    }
    this.drawRivers(explored);
    this.syncUnits(view.units, view, events);
    if (first) this.fitInitial();
  }

  private drawRivers(explored: Uint8Array): void {
    const g = this.riverLayer;
    g.clear();
    const m = this.view?.map;
    if (!m) return;
    const W = this.width;
    for (let i = 0; i < m.river.length; i++) {
      const r = m.river[i] as number;
      if (r === 0 || !explored[i]) continue;
      const to = neighborInDir(i, r - 1, W, this.height);
      if (to < 0) continue;
      const a = indexCenter(i, W);
      const b = indexCenter(to, W);
      const end = explored[to] ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // лёгкий изгиб, чтобы река не была идеально прямой
      const bend = ((i * 7919) % 11) - 5;
      const mx = (a.x + end.x) / 2 + bend * 0.8;
      const my = (a.y + end.y) / 2 - bend * 0.8;
      g.moveTo(a.x, a.y).quadraticCurveTo(mx, my, end.x, end.y);
    }
    g.stroke({ width: 6, color: 0x2c5a80, cap: 'round', join: 'round' });
    for (let i = 0; i < m.river.length; i++) {
      const r = m.river[i] as number;
      if (r === 0 || !explored[i]) continue;
      const to = neighborInDir(i, r - 1, W, this.height);
      if (to < 0) continue;
      const a = indexCenter(i, W);
      const b = indexCenter(to, W);
      const end = explored[to] ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const bend = ((i * 7919) % 11) - 5;
      g.moveTo(a.x, a.y).quadraticCurveTo(
        (a.x + end.x) / 2 + bend * 0.8,
        (a.y + end.y) / 2 - bend * 0.8,
        end.x,
        end.y,
      );
    }
    g.stroke({ width: 3, color: 0x6fa8d6, cap: 'round', join: 'round' });
  }

  /** Позиция юнита на тайле: военный и гражданский на одном тайле расходятся. */
  private unitPos(u: Unit, units: Unit[]): { x: number; y: number } {
    const c = indexCenter(u.tile, this.width);
    const shared = units.some((o) => o.tile === u.tile && o.id !== u.id);
    if (!shared) return c;
    const civ = UNITS[u.type]?.category === 'civilian';
    return civ ? { x: c.x - 11, y: c.y + 9 } : { x: c.x + 11, y: c.y - 9 };
  }

  private syncUnits(units: Unit[], view: PlayerView, events: { unitId?: number; path?: number[] }[]): void {
    const alive = new Set(units.map((u) => u.id));
    for (const [id, s] of this.unitSprites) {
      if (!alive.has(id)) {
        s.destroy();
        this.unitSprites.delete(id);
      }
    }
    for (const u of units) {
      const color = view.players[u.owner]?.color ?? 0x888888;
      let s = this.unitSprites.get(u.id);
      if (!s) {
        s = new Sprite(this.textures.unit(u.type, color));
        s.anchor.set(0.5);
        this.unitLayer.addChild(s);
        this.unitSprites.set(u.id, s);
        const p = this.unitPos(u, units);
        s.position.set(p.x, p.y);
      }
      s.alpha = u.owner === view.me && u.moves === 0 ? 0.72 : 1;
      const ev = events.find((e) => e.unitId === u.id && e.path && e.path.length > 0);
      const target = this.unitPos(u, units);
      if (ev?.path) {
        const pts = ev.path.slice(0, -1).map((t) => indexCenter(t, this.width));
        pts.push(target);
        this.anims = this.anims.filter((a) => a.sprite !== s);
        this.anims.push({ sprite: s, points: [{ x: s.x, y: s.y }, ...pts], t: 0 });
      } else if (!this.anims.some((a) => a.sprite === s)) {
        s.position.set(target.x, target.y);
      }
    }
  }

  private tickAnims(dt: number): void {
    if (this.anims.length === 0) return;
    for (const a of this.anims) {
      a.t += dt / STEP_MS;
      const seg = Math.min(Math.floor(a.t), a.points.length - 2);
      const f = Math.min(1, a.t - seg);
      const p0 = a.points[seg] as { x: number; y: number };
      const p1 = a.points[seg + 1] as { x: number; y: number };
      a.sprite.position.set(p0.x + (p1.x - p0.x) * f, p0.y + (p1.y - p0.y) * f);
    }
    this.anims = this.anims.filter((a) => a.t < a.points.length - 1);
  }

  // ---------------------------------------------------------------- оверлеи

  private static OUTLINE = hexPoints(HEX_R - 2);

  setHover(tile: number): void {
    const g = this.hoverLayer;
    g.clear();
    if (tile < 0 || !this.view) return;
    const c = indexCenter(tile, this.width);
    g.poly(MapRenderer.OUTLINE.map((v, k) => v + (k % 2 === 0 ? c.x : c.y))).stroke({
      width: 2.5,
      color: 0xf3d36b,
      alpha: 0.9,
    });
  }

  setSelection(unit: Unit | null): void {
    const g = this.overlayLayer;
    g.clear();
    if (!unit || !this.view) return;
    const c = indexCenter(unit.tile, this.width);
    g.poly(MapRenderer.OUTLINE.map((v, k) => v + (k % 2 === 0 ? c.x : c.y)))
      .fill({ color: 0xffe9a8, alpha: 0.25 })
      .stroke({ width: 3, color: 0xffffff, alpha: 0.95 });
  }

  /** Предпросмотр пути: первые `reachable` шагов — этот ход, остальные — позже. */
  setPath(path: number[] | null, reachable: number): void {
    const g = this.pathLayer;
    g.clear();
    if (!path || path.length === 0) return;
    path.forEach((t, k) => {
      const c = indexCenter(t, this.width);
      const now = k < reachable;
      g.circle(c.x, c.y, k === path.length - 1 ? 7 : 4)
        .fill({ color: now ? 0xfff2c0 : 0xd08a5a, alpha: 0.95 })
        .stroke({ width: 1.5, color: 0x2a1d10 });
    });
  }

  // ---------------------------------------------------------------- камера

  get zoom(): number {
    return this.world.scale.x;
  }

  private minZoom(): number {
    const { w, h } = worldSize(this.width, this.height);
    const fit = Math.min(this.app.screen.width / w, this.app.screen.height / h) * 0.9;
    return Math.max(MIN_ZOOM_ABS, Math.min(fit, 0.6));
  }

  private clampCamera(): void {
    if (!this.width) return;
    const { w, h } = worldSize(this.width, this.height);
    const s = this.zoom;
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const margin = 120;
    const clampAxis = (pos: number, worldLen: number, screenLen: number): number => {
      const len = worldLen * s;
      if (len + 2 * margin < screenLen) return (screenLen - len) / 2;
      return Math.min(margin, Math.max(screenLen - len - margin, pos));
    };
    this.world.position.set(clampAxis(this.world.x, w, sw), clampAxis(this.world.y, h, sh));
  }

  private fitInitial(): void {
    this.world.scale.set(1);
    const me = this.view?.units.find((u) => u.owner === this.view?.me);
    if (me) this.centerOn(me.tile);
    else this.clampCamera();
  }

  centerOn(tile: number): void {
    const c = indexCenter(tile, this.width);
    this.world.position.set(
      this.app.screen.width / 2 - c.x * this.zoom,
      this.app.screen.height / 2 - c.y * this.zoom,
    );
    this.clampCamera();
    this.cb.onCamera();
  }

  /** Центрировать камеру на мировой точке (для миникарты). */
  centerOnWorld(wx: number, wy: number): void {
    this.world.position.set(
      this.app.screen.width / 2 - wx * this.zoom,
      this.app.screen.height / 2 - wy * this.zoom,
    );
    this.clampCamera();
    this.cb.onCamera();
  }

  panBy(dx: number, dy: number): void {
    this.world.position.set(this.world.x + dx, this.world.y + dy);
    this.clampCamera();
    this.cb.onCamera();
  }

  zoomAt(factor: number, sx = this.app.screen.width / 2, sy = this.app.screen.height / 2): void {
    const old = this.zoom;
    const next = Math.max(this.minZoom(), Math.min(MAX_ZOOM, old * factor));
    if (next === old) return;
    const wx = (sx - this.world.x) / old;
    const wy = (sy - this.world.y) / old;
    this.world.scale.set(next);
    this.world.position.set(sx - wx * next, sy - wy * next);
    this.clampCamera();
    this.cb.onCamera();
  }

  /** Видимая область в мировых координатах. */
  viewport(): { x: number; y: number; w: number; h: number } {
    const s = this.zoom;
    return {
      x: -this.world.x / s,
      y: -this.world.y / s,
      w: this.app.screen.width / s,
      h: this.app.screen.height / s,
    };
  }

  private screenToTile(sx: number, sy: number): number {
    const s = this.zoom;
    return pixelToIndex((sx - this.world.x) / s, (sy - this.world.y) / s, this.width, this.height);
  }

  // ---------------------------------------------------------------- ввод

  private bindInput(canvas: HTMLCanvasElement): void {
    const local = (e: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = local(e);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 1) {
        this.dragStart = { x: p.x, y: p.y, px: this.world.x, py: this.world.y };
        this.moved = false;
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this.moved = true;
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = local(e);
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchDist > 0) this.zoomAt(d / this.pinchDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
        this.pinchDist = d;
        return;
      }
      if (this.dragStart && this.pointers.size === 1) {
        const dx = p.x - this.dragStart.x;
        const dy = p.y - this.dragStart.y;
        if (!this.moved && Math.hypot(dx, dy) > CLICK_SLOP) this.moved = true;
        if (this.moved) {
          this.world.position.set(this.dragStart.px + dx, this.dragStart.py + dy);
          this.clampCamera();
          this.cb.onCamera();
          return;
        }
      }
      this.cb.onHover(this.screenToTile(p.x, p.y));
    });
    const end = (e: PointerEvent) => {
      const p = local(e);
      const wasClick = this.pointers.size === 1 && !this.moved && this.dragStart !== null;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchDist = 0;
      if (this.pointers.size === 0) this.dragStart = null;
      if (wasClick && e.type === 'pointerup') {
        const tile = this.screenToTile(p.x, p.y);
        if (tile >= 0) this.cb.onClick(tile, e.button);
      }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => this.cb.onHover(-1));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = local(e);
        this.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
      },
      { passive: false },
    );
  }
}
