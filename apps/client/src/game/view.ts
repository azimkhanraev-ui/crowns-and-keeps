import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { GameMap, MatchSettings } from '@ck/shared';
import { World } from '../render/world';
import { RtsCamera } from '../camera/rtsCamera';
import { minimapBase } from '../render/minimap';
import type { FromWorker, ToWorker } from '../sim/protocol';
import { PLAYER_COLORS } from '../render/palette';

export const loading = signal<string | null>('game.loadingMap');
export const fps = signal(0);

/**
 * Партия на экране: поток симуляции, сцена, камеры и ввод. Создаётся экраном игры, живёт,
 * пока открыт экран.
 */
export class GameView {
  readonly world: World;
  rts: RtsCamera | null = null;
  map: GameMap | null = null;
  minimap: HTMLCanvasElement | null = null;
  private worker: Worker;
  private raf = 0;
  private last = performance.now();
  private keys = new Set<string>();
  private mouse = { x: -1, y: -1, inside: false };
  private drag: { x: number; y: number } | null = null;
  private frames = 0;
  private fpsT = 0;
  private disposers: (() => void)[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    readonly settings: MatchSettings,
  ) {
    this.world = new World(canvas);
    this.worker = new Worker(new URL('../sim/sim.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.onWorker(e.data);
    this.send({ t: 'start', settings });
    this.bindInput();
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  send(m: ToWorker) {
    this.worker.postMessage(m);
  }

  private onWorker(m: FromWorker) {
    if (m.t === 'map') {
      this.map = m.map;
      this.world.setMap(m.map);
      this.rts = new RtsCamera(m.map.size, this.world.ground);
      const s = m.map.starts[0]!;
      this.rts.jumpTo(s.x + 0.5, s.y + 0.5);
      this.minimap = minimapBase(m.map, 256);
      loading.value = null;
    } else if (m.t === 'error') {
      loading.value = null;
      console.error(m.message);
    }
  }

  private bind<K extends keyof WindowEventMap>(
    target: Window | HTMLElement,
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ) {
    target.addEventListener(type, fn as EventListener, opts);
    this.disposers.push(() => target.removeEventListener(type, fn as EventListener, opts));
  }

  private bindInput() {
    const c = this.canvas;
    this.bind(window, 'resize', () => this.resize());
    this.bind(window, 'keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.code);
    });
    this.bind(window, 'keyup', (e) => this.keys.delete(e.code));
    this.bind(window, 'blur', () => this.keys.clear());
    this.bind(c, 'mousemove', (e) => {
      this.mouse = { x: e.clientX, y: e.clientY, inside: true };
      if (this.drag && this.rts) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        this.drag = { x: e.clientX, y: e.clientY };
        this.rts.pan(-dx * 0.08, dy * 0.08);
      }
    });
    this.bind(c, 'mouseleave', () => (this.mouse.inside = false));
    this.bind(c, 'mousedown', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        this.drag = { x: e.clientX, y: e.clientY };
      }
    });
    this.bind(window, 'mouseup', (e) => {
      if (e.button === 1) this.drag = null;
    });
    this.bind(
      c,
      'wheel',
      (e) => {
        e.preventDefault();
        this.rts?.zoom(Math.sign(e.deltaY) * 0.12);
      },
      { passive: false },
    );
    this.bind(c, 'contextmenu', (e) => e.preventDefault());
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.world.resize(Math.max(1, r.width), Math.max(1, r.height));
  }

  private loop = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 0.5) {
      fps.value = Math.round(this.frames / this.fpsT);
      this.frames = 0;
      this.fpsT = 0;
    }
    if (this.rts) {
      this.updateRtsInput(dt);
      this.rts.update(this.world.camera, dt);
      const t = this.rts.target;
      this.world.focus(t.x, t.y, t.z, this.rts.dist);
    }
    this.world.render();
    this.raf = requestAnimationFrame(this.loop);
  };

  private updateRtsInput(dt: number) {
    const r = this.rts!;
    const k = this.keys;
    const speed = 42 * dt;
    let dx = 0;
    let dz = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) dz += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) dz -= 1;
    // Край экрана
    if (this.mouse.inside && !this.drag) {
      const rect = this.canvas.getBoundingClientRect();
      const edge = 6;
      if (this.mouse.x <= rect.left + edge) dx -= 1;
      if (this.mouse.x >= rect.right - edge) dx += 1;
      if (this.mouse.y <= rect.top + edge) dz += 1;
      if (this.mouse.y >= rect.bottom - edge) dz -= 1;
    }
    if (dx || dz) r.pan(dx * speed, dz * speed);
    if (k.has('KeyQ')) r.rotate(-1.6 * dt);
    if (k.has('KeyE')) r.rotate(1.6 * dt);
    if (k.has('Equal') || k.has('NumpadAdd')) r.zoom(-1.2 * dt);
    if (k.has('Minus') || k.has('NumpadSubtract')) r.zoom(1.2 * dt);
  }

  /** Отметки на миникарте: старты (замки) игроков; юниты — с этапа M2 */
  drawMinimapOverlay(g: CanvasRenderingContext2D, k: number) {
    if (!this.map) return;
    this.map.starts.forEach((s, i) => {
      g.fillStyle = '#' + PLAYER_COLORS[this.settings.players[i]?.color ?? i]!.toString(16).padStart(6, '0');
      g.strokeStyle = '#000';
      g.lineWidth = 1;
      g.fillRect(s.x * k - 4, s.y * k - 4, 8, 8);
      g.strokeRect(s.x * k - 4, s.y * k - 4, 8, 8);
    });
  }

  /** Четыре угла экрана, спроецированные на плоскость земли под центром взгляда (для миникарты) */
  viewQuad(): [number, number][] {
    if (!this.rts) return [];
    const cam = this.world.camera;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.rts.target.y);
    const ray = new THREE.Raycaster();
    const out: [number, number][] = [];
    for (const [x, y] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      ray.setFromCamera(new THREE.Vector2(x, y), cam);
      const p = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, p)) out.push([p.x, p.z]);
      else {
        // Луч выше горизонта: точка далеко по направлению взгляда
        const d = ray.ray.direction;
        out.push([cam.position.x + d.x * 300, cam.position.z + d.z * 300]);
      }
    }
    return out;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.worker.terminate();
    for (const d of this.disposers) d();
    this.world.dispose();
  }
}
