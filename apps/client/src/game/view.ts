import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { Command, GameMap, MatchSettings, PlayerState } from '@ck/shared';
import { World } from '../render/world';
import { RtsCamera } from '../camera/rtsCamera';
import { minimapBase } from '../render/minimap';
import { UnitRenderer } from '../render/units';
import { buildKeeps } from '../render/keep';
import { PLAYER_COLORS } from '../render/palette';
import { RtsInput } from '../input/rtsInput';
import type { FromWorker, HeroHud, ToWorker } from '../sim/protocol';
import { KingMode, lockedOn, viewMode } from './kingMode';
import { controls, is } from './controls';

export const loading = signal<string | null>('game.loadingMap');
export const fps = signal(0);
export const heroHud = signal<HeroHud | null>(null);
/** Итог партии: null — идёт */
export const gameOver = signal<{ won: boolean } | null>(null);

/**
 * Партия на экране: поток симуляции, сцена, камеры и ввод. Создаётся экраном игры и живёт,
 * пока открыт экран.
 */
export class GameView {
  readonly world: World;
  readonly units: UnitRenderer;
  rts: RtsCamera | null = null;
  input: RtsInput | null = null;
  map: GameMap | null = null;
  players: PlayerState[] = [];
  minimap: HTMLCanvasElement | null = null;
  readonly me = 0;
  private worker: Worker;
  private raf = 0;
  private last = performance.now();
  private keys = new Set<string>();
  private mouse = { x: -1, y: -1, inside: false };
  private pan: { x: number; y: number } | null = null;
  private frames = 0;
  private fpsT = 0;
  private disposers: (() => void)[] = [];
  private overlay: CanvasRenderingContext2D;
  king: KingMode | null = null;
  /** Перелёт камеры между видами: откуда и сколько прошло (0..1) */
  private flight: { pos: THREE.Vector3; quat: THREE.Quaternion; t: number } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    readonly settings: MatchSettings,
  ) {
    this.world = new World(canvas);
    this.overlay = overlay.getContext('2d')!;
    this.units = new UnitRenderer((owner) => this.colorOf(owner));
    this.world.scene.add(this.units.group);
    this.worker = new Worker(new URL('../sim/sim.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.onWorker(e.data);
    this.post({ t: 'start', settings });
    this.bindInput();
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  colorOf(owner: number): number {
    const c = this.players[owner]?.color ?? owner;
    return PLAYER_COLORS[c % PLAYER_COLORS.length]!;
  }

  post(m: ToWorker) {
    this.worker.postMessage(m);
  }

  command(cmd: Command) {
    this.post({ t: 'cmd', cmd });
  }

  private onWorker(m: FromWorker) {
    if (m.t === 'map') {
      this.map = m.map;
      this.players = m.players;
      this.world.setMap(m.map);
      this.rts = new RtsCamera(m.map.size, this.world.ground);
      const me = m.players[this.me]!;
      this.rts.jumpTo(me.keepX + 0.5 + 6, me.keepY + 0.5 + 6);
      this.minimap = minimapBase(m.map, 256);
      const size = m.map.size;
      this.world.scene.add(
        buildKeeps(
          m.players.map((p) => ({
            x: p.keepX,
            y: this.world.ground(p.keepX, p.keepY),
            z: p.keepY,
            face: Math.atan2(size / 2 - p.keepY, size / 2 - p.keepX),
            color: this.colorOf(p.id),
          })),
          this.world.ground,
        ),
      );
      this.input = new RtsInput(
        this.canvas,
        this.world.camera,
        this.units,
        () => this.world.terrain,
        this.me,
        (c) => this.command(c),
      );
      const keeps = m.players.map((p) => ({
        x: p.keepX,
        z: p.keepY,
        top: this.world.ground(p.keepX, p.keepY) + 6.5,
      }));
      this.king = new KingMode(
        this.world.ground,
        (c) => this.command(c),
        (x, y, z) => keeps.some((k) => Math.abs(x - k.x) < 2.5 && Math.abs(z - k.z) < 2.5 && y < k.top),
      );
      loading.value = null;
    } else if (m.t === 'frame') {
      this.units.applySnapshot(m.tick, m.units, m.projectiles, m.tickMs);
      heroHud.value = m.hero;
      if (m.winner >= 0 || m.winner === -2) {
        if (!gameOver.value) {
          gameOver.value = { won: m.won };
          this.toRts();
        }
      }
      this.input?.refresh();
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
      // F5 в партии — переключение вида, а не перезагрузка страницы (D10)
      if (is('kingToggle', e.code) || is('kingToggleAlt', e.code)) {
        e.preventDefault();
        if (!e.repeat) this.toggleKing();
        return;
      }
      this.keys.add(e.code);
      if (viewMode.value === 'king') {
        if (is('backToRts', e.code)) {
          e.preventDefault();
          this.toRts();
          return;
        }
        const hero = heroHud.value;
        if (this.king?.keyDown(e, this.units.views, this.me, hero?.id ?? 0)) e.preventDefault();
        return;
      }
      if (this.input?.keyDown(e)) e.preventDefault();
    });
    this.bind(window, 'keyup', (e) => {
      this.keys.delete(e.code);
      if (viewMode.value === 'king') this.king?.keyUp(e, this.units.views, this.me, heroHud.value?.id ?? 0);
    });
    this.bind(window, 'beforeunload', (e) => {
      e.preventDefault();
      e.returnValue = '';
    });
    this.bind(window, 'blur', () => this.keys.clear());
    this.bind(c, 'mousemove', (e) => {
      this.mouse = { x: e.clientX, y: e.clientY, inside: true };
      if (viewMode.value === 'king') {
        if (document.pointerLockElement === c) this.king?.mouseMove(e.movementX, e.movementY);
        return;
      }
      if (this.pan && this.rts) {
        const dx = e.clientX - this.pan.x;
        const dy = e.clientY - this.pan.y;
        this.pan = { x: e.clientX, y: e.clientY };
        this.rts.pan(-dx * 0.08, dy * 0.08);
      }
      this.input?.mouseMove(e);
    });
    this.bind(c, 'mouseleave', () => (this.mouse.inside = false));
    this.bind(c, 'mousedown', (e) => {
      if (viewMode.value === 'king') {
        e.preventDefault();
        if (document.pointerLockElement !== c) this.lockPointer();
        else this.king?.mouseDown(e.button);
        return;
      }
      if (e.button === 1) {
        e.preventDefault();
        this.pan = { x: e.clientX, y: e.clientY };
        return;
      }
      this.input?.mouseDown(e);
    });
    this.bind(window, 'mouseup', (e) => {
      if (viewMode.value === 'king') {
        this.king?.mouseUp(e.button);
        return;
      }
      if (e.button === 1) this.pan = null;
      this.input?.mouseUp(e);
    });
    this.bind(
      c,
      'wheel',
      (e) => {
        e.preventDefault();
        if (viewMode.value === 'king') this.king?.cam.zoom(Math.sign(e.deltaY) * 0.12);
        else this.rts?.zoom(Math.sign(e.deltaY) * 0.12);
      },
      { passive: false },
    );
    this.bind(c, 'contextmenu', (e) => e.preventDefault());
  }

  private lockPointer() {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch {
      /* без захвата мыши камера крутится, только пока курсор над окном */
    }
  }

  private startFlight() {
    const cam = this.world.camera;
    this.flight = { pos: cam.position.clone(), quat: cam.quaternion.clone(), t: 0 };
  }

  /** F5 / V / кнопка на панели: из RTS-вида в короля и обратно */
  toggleKing() {
    if (viewMode.value === 'king') {
      this.toRts();
      return;
    }
    const hero = heroHud.value;
    if (!this.king || !hero) return;
    this.startFlight();
    this.king.enter(hero);
    this.input?.select([]);
    viewMode.value = 'king';
    this.lockPointer();
  }

  /** Tab: обратно в RTS-вид над королём */
  toRts() {
    if (viewMode.value !== 'king' || !this.king) return;
    this.startFlight();
    this.king.leave();
    this.rts?.jumpTo(this.king.pred.x, this.king.pred.z);
    viewMode.value = 'rts';
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.world.resize(Math.max(1, r.width), Math.max(1, r.height));
    const o = this.overlay.canvas;
    o.width = Math.max(1, r.width);
    o.height = Math.max(1, r.height);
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
    const cam = this.world.camera;
    let override: { id: number; pos: THREE.Vector3; facing: number } | undefined;
    const king = viewMode.value === 'king' && this.king;
    if (king) {
      const hero = heroHud.value;
      if (!hero) this.toRts();
      else {
        king.frame(dt, this.keys, hero, this.units.views.get(hero.id), this.units.views, cam);
        const p = king.pred;
        this.world.focus(p.x, p.y, p.z, 14);
        override = { id: hero.id, pos: p, facing: king.facing };
      }
    }
    if (!king && this.rts) {
      this.updateRtsInput(dt);
      this.rts.update(cam, dt);
      const t = this.rts.target;
      this.world.focus(t.x, t.y, t.z, this.rts.dist);
    }
    // Плавный перелёт камеры между видами
    if (this.flight) {
      this.flight.t = Math.min(1, this.flight.t + dt / 0.75);
      const e = this.flight.t * this.flight.t * (3 - 2 * this.flight.t);
      cam.position.lerpVectors(this.flight.pos, cam.position, e);
      cam.quaternion.slerpQuaternions(this.flight.quat, cam.quaternion, e);
      if (this.flight.t >= 1) this.flight = null;
    }
    const fov = viewMode.value === 'king' ? controls.value.fov : 45;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 6));
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    this.units.update(cam, dt, override);
    this.world.render();
    this.drawOverlay();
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
    if (this.mouse.inside && !this.pan && !this.input?.dragRect) {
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

  /** Рамка выделения и полоски здоровья выделенных и раненых бойцов рядом с камерой */
  private drawOverlay() {
    const g = this.overlay;
    const W = g.canvas.width;
    const H = g.canvas.height;
    g.clearRect(0, 0, W, H);
    const rect = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3();
    const cam = this.world.camera;
    for (const u of this.units.views.values()) {
      const sel = this.units.selected.has(u.id);
      if (u.hp <= 0 || (!sel && u.hp >= 0.999)) continue;
      if (u.pos.distanceToSquared(cam.position) > 70 * 70) continue;
      v.set(u.pos.x, u.pos.y + 1.25, u.pos.z).project(cam);
      if (v.z > 1 || v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1) continue;
      const x = ((v.x + 1) / 2) * W;
      const y = ((1 - v.y) / 2) * H;
      const w = 22;
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
      g.fillStyle = u.hp > 0.5 ? '#5bd34a' : u.hp > 0.25 ? '#e3c23a' : '#e0452f';
      g.fillRect(x - w / 2, y, w * u.hp, 3);
    }
    const lock = lockedOn.value ? this.units.views.get(lockedOn.value) : undefined;
    if (lock && viewMode.value === 'king') {
      v.set(lock.pos.x, lock.pos.y + 0.9, lock.pos.z).project(cam);
      if (v.z < 1) {
        const x = ((v.x + 1) / 2) * W;
        const y = ((1 - v.y) / 2) * H;
        g.strokeStyle = '#ff5a3c';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y - 9);
        g.lineTo(x + 9, y);
        g.lineTo(x, y + 9);
        g.lineTo(x - 9, y);
        g.closePath();
        g.stroke();
      }
    }
    const d = viewMode.value === 'rts' ? this.input?.dragRect : null;
    if (d) {
      g.strokeStyle = '#9dff7a';
      g.fillStyle = 'rgba(140,255,110,0.12)';
      g.lineWidth = 1.5;
      const x = Math.min(d.x0, d.x1) - rect.left;
      const y = Math.min(d.y0, d.y1) - rect.top;
      g.fillRect(x, y, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      g.strokeRect(x, y, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
    }
  }

  /** Отметки на миникарте: крепости и бойцы */
  drawMinimapOverlay(g: CanvasRenderingContext2D, k: number) {
    if (!this.map) return;
    for (const u of this.units.views.values()) {
      if (u.hp <= 0) continue;
      g.fillStyle = '#' + this.colorOf(u.owner).toString(16).padStart(6, '0');
      g.fillRect(u.pos.x * k - 1, u.pos.z * k - 1, 2.5, 2.5);
    }
    for (const p of this.players) {
      g.fillStyle = '#' + this.colorOf(p.id).toString(16).padStart(6, '0');
      g.strokeStyle = '#000';
      g.lineWidth = 1;
      g.fillRect(p.keepX * k - 4, p.keepY * k - 4, 8, 8);
      g.strokeRect(p.keepX * k - 4, p.keepY * k - 4, 8, 8);
    }
  }

  /** Четыре угла экрана на плоскости земли под центром взгляда (для миникарты) */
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
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    viewMode.value = 'rts';
    lockedOn.value = 0;
    heroHud.value = null;
    gameOver.value = null;
  }
}
