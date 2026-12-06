import * as THREE from 'three';
import { signal } from '@preact/signals';
import { ANGLES, FX, HERO, TPS, UNIT_TYPES, type Command, type KingInput } from '@ck/shared';
import { KingCamera } from '../camera/kingCamera';
import { controls, is } from './controls';
import { showToast } from './toast';
import type { UnitView } from '../render/units';
import type { HeroHud } from '../sim/protocol';

export type ViewMode = 'rts' | 'king';
export const viewMode = signal<ViewMode>('rts');

/** Пункты кругового меню приказов (R): по часовой стрелке от верха */
export const RADIAL = ['follow', 'hold', 'attack', 'retreat', 'wall', 'gate'] as const;
export type RadialItem = (typeof RADIAL)[number];
/** Стены и ворота — после этапа «Замок» (M5) */
export const RADIAL_DISABLED = new Set<RadialItem>(['wall', 'gate']);
export const radial = signal<{ open: boolean; pick: number }>({ open: false, pick: -1 });
export const lockedOn = signal(0);

const TWO_PI = Math.PI * 2;
const toAngle = (rad: number) => ((Math.round((rad / TWO_PI) * ANGLES) % ANGLES) + ANGLES) % ANGLES;
const KING_SPEED = (UNIT_TYPES.king.speed * TPS) / FX;
/** Удержание ЛКМ дольше этого — сильный удар */
const HEAVY_HOLD = 0.32;
const ORDER_RADIUS = 22;

/**
 * Управление королём от третьего лица. Ввод отправляется в симуляцию каждый тик (20 раз в секунду),
 * а на экране король движется сразу — предсказание клиента, мягко подтягиваемое к симуляции.
 */
export class KingMode {
  readonly cam: KingCamera;
  readonly pred = new THREE.Vector3();
  facing = 0;
  private sendAcc = 0;
  private lmbAt = -1;
  private attack: 0 | 1 | 2 = 0;
  private dodge = false;
  private block = false;
  private radialVec = { x: 0, y: 0 };
  private hasPred = false;
  private time = 0;
  private hud: HeroHud | null = null;

  constructor(
    private ground: (x: number, z: number) => number,
    private send: (c: Command) => void,
    solid?: (x: number, y: number, z: number) => boolean,
  ) {
    this.cam = new KingCamera(ground, solid);
  }

  enter(hero: HeroHud) {
    this.pred.set(hero.x, hero.y, hero.z);
    this.hasPred = true;
    this.cam.yaw = hero.facing;
    this.cam.pitch = 0.32;
    this.facing = hero.facing;
    this.attack = 0;
    this.dodge = false;
    this.block = false;
    this.lmbAt = -1;
    lockedOn.value = 0;
    this.send({ type: 'kingControl', manual: true });
  }

  leave() {
    this.hasPred = false;
    radial.value = { open: false, pick: -1 };
    lockedOn.value = 0;
    this.send({ type: 'kingControl', manual: false });
  }

  mouseMove(dx: number, dy: number) {
    if (radial.value.open) {
      // Пока открыто круговое меню, мышь выбирает сектор, а не крутит камеру
      const v = this.radialVec;
      v.x = Math.max(-120, Math.min(120, v.x + dx));
      v.y = Math.max(-120, Math.min(120, v.y + dy));
      if (v.x * v.x + v.y * v.y > 30 * 30) {
        const a = Math.atan2(v.x, -v.y); // 0 — вверх, по часовой
        const pick = Math.round(((a + TWO_PI) % TWO_PI) / (TWO_PI / RADIAL.length)) % RADIAL.length;
        if (pick !== radial.value.pick) radial.value = { open: true, pick };
      }
      return;
    }
    const c = controls.value;
    this.cam.look(dx, dy, c.sensitivity, c.invertY);
  }

  mouseDown(button: number) {
    if (radial.value.open) return;
    if (button === 0) this.lmbAt = this.time;
    else if (button === 2) this.block = true;
  }

  mouseUp(button: number) {
    if (button === 0 && this.lmbAt >= 0) {
      if (this.time - this.lmbAt < HEAVY_HOLD) this.attack = 1;
      this.lmbAt = -1;
    } else if (button === 2) this.block = false;
  }

  /** Клавиши режима короля; true — клавиша обработана */
  keyDown(e: KeyboardEvent, views: Map<number, UnitView>, me: number, _heroId: number): boolean {
    if (is('dodge', e.code)) {
      this.dodge = true;
      return true;
    }
    if (is('radial', e.code)) {
      if (!e.repeat) {
        this.radialVec = { x: 0, y: 0 };
        radial.value = { open: true, pick: -1 };
      }
      return true;
    }
    if (is('lockOn', e.code)) {
      lockedOn.value = lockedOn.value ? 0 : (this.pickTarget(views, me)?.id ?? 0);
      return true;
    }
    const hud = this.hud;
    if (is('mount', e.code)) {
      if (!e.repeat && hud && !hud.wounded) this.send({ type: 'kingAction', action: 'mount' });
      return true;
    }
    if (is('edict', e.code)) {
      if (e.repeat || !hud) return true;
      if (hud.rallyCd > 0) showToast('king.rallyWait', { s: Math.ceil(hud.rallyCd) });
      else {
        this.send({ type: 'kingAction', action: 'rally' });
        showToast('king.rallied');
      }
      return true;
    }
    if (is('interact', e.code)) {
      if (e.repeat || !hud) return true;
      if (!hud.nearKeep) showToast('king.restFar');
      else if (hud.restCd > 0) showToast('king.restWait', { s: Math.ceil(hud.restCd) });
      else {
        this.send({ type: 'kingAction', action: 'rest' });
        showToast('king.rested');
      }
      return true;
    }
    if (/^Digit[1-4]$/.test(e.code)) return true;
    return false;
  }

  keyUp(e: KeyboardEvent, views: Map<number, UnitView>, me: number, heroId: number) {
    if (is('radial', e.code) && radial.value.open) {
      const pick = radial.value.pick;
      radial.value = { open: false, pick: -1 };
      if (pick >= 0) this.order(RADIAL[pick]!, views, me, heroId);
    }
  }

  /** Приказ ближайшим своим бойцам из кругового меню */
  private order(item: RadialItem, views: Map<number, UnitView>, me: number, heroId: number) {
    if (RADIAL_DISABLED.has(item)) {
      showToast('king.soonWalls');
      return;
    }
    const units: number[] = [];
    for (const v of views.values())
      if (v.owner === me && v.id !== heroId && v.hp > 0 && v.pos.distanceTo(this.pred) <= ORDER_RADIUS)
        units.push(v.id);
    if (!units.length) {
      showToast('king.nobodyNear');
      return;
    }
    if (item === 'follow') this.send({ type: 'follow', units, target: heroId });
    else if (item === 'hold') this.send({ type: 'hold', units });
    else if (item === 'retreat') this.send({ type: 'retreat', units });
    else if (item === 'attack') {
      const t = (lockedOn.value && views.get(lockedOn.value)) || this.pickTarget(views, me);
      if (!t) {
        showToast('king.noTarget');
        return;
      }
      this.send({ type: 'attack', units, target: t.id });
    }
    showToast(`king.ordered.${item}`, { n: units.length });
  }

  /** Ближайший враг перед камерой (конус ±40°, до 25 тайлов) */
  private pickTarget(views: Map<number, UnitView>, me: number): UnitView | null {
    const f = this.cam.forward();
    let best: UnitView | null = null;
    let bestScore = Infinity;
    for (const v of views.values()) {
      if (v.owner === me || v.hp <= 0) continue;
      const dx = v.pos.x - this.pred.x;
      const dz = v.pos.z - this.pred.z;
      const d = Math.hypot(dx, dz);
      if (d > 25 || d < 0.01) continue;
      const cos = (dx * f.x + dz * f.z) / d;
      if (cos < 0.76) continue;
      const score = d * (2 - cos);
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  /**
   * Кадр: ввод → команда (20 раз в секунду), предсказание позиции, камера.
   * server — интерполированное положение короля из симуляции.
   */
  frame(
    dt: number,
    keys: Set<string>,
    hud: HeroHud | null,
    server: UnitView | undefined,
    views: Map<number, UnitView>,
    camera: THREE.PerspectiveCamera,
  ) {
    this.time += dt;
    this.hud = hud;
    const k = controls.value.keys;
    const down = (a: keyof typeof k) => keys.has(k[a]) || (k[a] === 'ShiftLeft' && keys.has('ShiftRight'));
    // Удержание ЛКМ — сильный удар срабатывает сразу по достижении порога
    if (this.lmbAt >= 0 && this.time - this.lmbAt >= HEAVY_HOLD) {
      this.attack = 2;
      this.lmbAt = -1;
    }
    const wounded = !!hud && hud.wounded > 0;
    const target = lockedOn.value ? views.get(lockedOn.value) : undefined;
    if (lockedOn.value && (!target || target.hp <= 0 || target.pos.distanceTo(this.pred) > 30))
      lockedOn.value = 0;
    if (target && target.hp > 0) this.cam.trackTarget(this.pred, target.pos, dt);
    const f = this.cam.forward();
    const fx = f.x;
    const fz = f.z;
    const fwd = (down('forward') ? 1 : 0) - (down('back') ? 1 : 0);
    const side = (down('right') ? 1 : 0) - (down('left') ? 1 : 0);
    const mx = fx * fwd - fz * side;
    const mz = fz * fwd + fx * side;
    const mag = Math.hypot(mx, mz);
    const sprint = down('sprint');
    // Король смотрит туда же, куда камера (удар и блок — по направлению взгляда)
    this.facing = Math.atan2(fz, fx);
    const input: KingInput = {
      moveDir: mag ? toAngle(Math.atan2(mz, mx)) : 0,
      moveMag: mag && !wounded ? 255 : 0,
      facing: toAngle(this.facing),
      sprint,
      attack: this.attack,
      block: this.block,
      dodge: this.dodge,
    };
    this.sendAcc += dt;
    if (this.sendAcc >= 1 / TPS) {
      this.sendAcc = Math.min(this.sendAcc - 1 / TPS, 1 / TPS);
      this.send({ type: 'king', input });
      this.attack = 0;
      this.dodge = false;
    }
    // Предсказание: двигаемся сразу, а симуляция мягко поправляет
    if (server) {
      if (!this.hasPred || wounded || this.pred.distanceTo(server.pos) > 2.5) {
        this.pred.copy(server.pos);
        this.hasPred = true;
      }
      if (mag && !wounded) {
        let sp = KING_SPEED;
        if (hud?.mounted) sp *= HERO.mountedMul;
        if (this.block && !hud?.mounted) sp /= 2;
        else if (sprint && hud && hud.stamina > 1) sp *= HERO.sprintMul;
        this.pred.x += (mx / mag) * sp * dt;
        this.pred.z += (mz / mag) * sp * dt;
      }
      const pull = 1 - Math.exp(-dt * (mag ? 3 : 8));
      this.pred.x += (server.pos.x - this.pred.x) * pull;
      this.pred.z += (server.pos.z - this.pred.z) * pull;
      this.pred.y = this.ground(this.pred.x, this.pred.z);
    }
    this.cam.pose(this.pred, dt, camera.position, camera.quaternion);
  }
}
