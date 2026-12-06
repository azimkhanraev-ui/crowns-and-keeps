import { createRng, nextInt } from '../core/rng';
import { hashValue } from '../core/hash';
import { buildCosts, groundAt, type GameMap } from '../world/map';
import { generateMap } from '../world/mapgen';
import { ANGLES, FX, angleDiff, iatan2, icos, ilen, isin, TRIG_ONE } from './fixed';
import {
  astar,
  buildFlowField,
  flowNext,
  nearestPassable,
  SpatialHash,
  walkable,
  type FlowField,
} from './nav';
import { botThink } from './bot';
import { isCommand, type Command, type TimedCommand } from './commands';
import type { MatchSettings } from './settings';
import { ANIM, SIM_VERSION, type Order, type PlayerState, type SimState, type Unit } from './state';
import { TPS, UNIT_TYPES, damage, unitType, type UnitTypeId } from './units';
import {
  HERO,
  heroAction,
  heroAttackCost,
  heroIncoming,
  heroStrike,
  heroTick,
  kingAura,
  newHero,
} from './hero';
import type { KingInput } from './commands';

/** Сторона площадки крепости в тайлах (крепость непроходима) */
export const KEEP_SIZE = 4;
/** Сколько тиков лежит павший боец, прежде чем исчезнуть */
export const CORPSE_TICKS = 3 * TPS;
/** Скорость стрелы, FX за тик */
const ARROW_SPEED = Math.round((24 * FX) / TPS);
/** Как далеко бойцы уходят за врагом от места, где стояли */
const LEASH = 9 * FX;

/** Стартовая армия (до экономики M4) */
export const START_ARMY: [UnitTypeId, number][] = [
  ['spearman', 12],
  ['swordsman', 8],
  ['archer', 12],
  ['crossbowman', 4],
  ['knight', 4],
];

export type CommandResult = { ok: true } | { ok: false; error: string };

/**
 * Детерминированная симуляция партии. Состояние (SimState) сериализуется и хэшируется;
 * карта, стоимости проходимости и кэши путей восстанавливаются из настроек.
 */
export class Sim {
  readonly map: GameMap;
  /** Проходимость: рельеф + постройки; меняется — растёт navVersion */
  costs: Uint8Array;
  navVersion = 0;
  private baseCosts: Uint8Array;
  private blocked: Uint8Array;
  private flows = new Map<number, FlowField>();
  private grid: SpatialHash;
  private byId = new Map<number, Unit>();
  private xs = new Int32Array(0);
  private ys = new Int32Array(0);
  private alive = new Uint8Array(0);
  /** События тика для клиента (звуки, всплывающие сообщения) — не часть состояния */
  events: { kind: 'hit' | 'death' | 'shot' | 'rally'; x: number; y: number }[] = [];

  constructor(
    public state: SimState,
    map?: GameMap,
  ) {
    const s = state.settings;
    this.map =
      map ?? generateMap({ seed: s.seed, size: s.mapSize, type: s.mapType, players: s.players.length });
    this.baseCosts = buildCosts(this.map);
    this.blocked = new Uint8Array(this.baseCosts.length);
    for (const p of state.players) this.blockKeep(p);
    this.costs = this.computeCosts();
    this.grid = new SpatialHash(this.map.size);
    this.reindex();
  }

  /** Новая партия: игроки, крепости, короли и стартовые армии */
  static create(settings: MatchSettings, map?: GameMap): Sim {
    const m =
      map ??
      generateMap({
        seed: settings.seed,
        size: settings.mapSize,
        type: settings.mapType,
        players: settings.players.length,
      });
    const state: SimState = {
      version: SIM_VERSION,
      tick: 0,
      rng: createRng(`sim:${settings.seed}`),
      nextId: 1,
      settings,
      players: settings.players.map((p, i) => ({
        id: i,
        name: p.name,
        color: p.color,
        team: p.team,
        civId: p.civId,
        leaderId: p.leaderId,
        isHuman: p.isHuman,
        keepX: m.starts[i]!.x,
        keepY: m.starts[i]!.y,
        king: 0,
        defeated: false,
      })),
      units: [],
      projectiles: [],
      winner: -1,
    };
    const sim = new Sim(state, m);
    for (const p of state.players) sim.spawnStart(p);
    return sim;
  }

  private blockKeep(p: PlayerState) {
    const h = KEEP_SIZE / 2;
    for (let y = p.keepY - h; y < p.keepY + h; y++)
      for (let x = p.keepX - h; x < p.keepX + h; x++) this.blocked[y * this.map.size + x] = 1;
  }

  private computeCosts(): Uint8Array {
    const c = new Uint8Array(this.baseCosts);
    for (let i = 0; i < c.length; i++) if (this.blocked[i]) c[i] = 0;
    return c;
  }

  /** Проходимость изменилась (стена построена или разрушена): пути пересчитываются */
  setBlocked(tiles: number[], on: boolean) {
    for (const i of tiles) this.blocked[i] = on ? 1 : 0;
    this.costs = this.computeCosts();
    this.navVersion++;
    this.flows.clear();
    for (const u of this.state.units) u.path = [];
  }

  /** Король и армия перед крепостью, лицом к центру карты */
  private spawnStart(p: PlayerState) {
    const size = this.map.size;
    const cx = p.keepX * FX + FX / 2;
    const cy = p.keepY * FX + FX / 2;
    const face = iatan2((size * FX) / 2 - cy, (size * FX) / 2 - cx);
    const fx = icos(face);
    const fy = isin(face);
    const king = this.spawn(
      p.id,
      'king',
      cx + Math.trunc((fx * 3 * FX) / TRIG_ONE),
      cy + Math.trunc((fy * 3 * FX) / TRIG_ONE),
    );
    king.facing = face;
    king.hero = newHero();
    p.king = king.id;
    // Отряды строем в 5 тайлах перед крепостью
    const kinds = START_ARMY.flatMap(([t, n]) => Array.from({ length: n }, () => t));
    const slots = formation(
      kinds.length,
      cx + Math.trunc((fx * 7 * FX) / TRIG_ONE),
      cy + Math.trunc((fy * 7 * FX) / TRIG_ONE),
      face,
      FX + 40,
    );
    kinds.forEach((t, k) => {
      const s = slots[k]!;
      const tile = nearestPassable(this.costs, size, this.tileOf(s[0], s[1]));
      const x = tile >= 0 && tile !== this.tileOf(s[0], s[1]) ? (tile % size) * FX + FX / 2 : s[0];
      const y = tile >= 0 && tile !== this.tileOf(s[0], s[1]) ? ((tile / size) | 0) * FX + FX / 2 : s[1];
      const u = this.spawn(p.id, t, x, y);
      u.facing = face;
    });
  }

  spawn(owner: number, type: UnitTypeId, x: number, y: number): Unit {
    const u: Unit = {
      id: this.state.nextId++,
      owner,
      type,
      x,
      y,
      facing: 0,
      hp: UNIT_TYPES[type].hp,
      order: { kind: 'idle' },
      queue: [],
      target: 0,
      gx: x,
      gy: y,
      flow: -1,
      path: [],
      hx: x,
      hy: y,
      cd: 0,
      strike: 0,
      anim: ANIM.idle,
      animAt: 0,
      moving: false,
      dead: 0,
    };
    this.state.units.push(u);
    this.byId.set(u.id, u);
    return u;
  }

  unit(id: number): Unit | undefined {
    const u = this.byId.get(id);
    return u && !u.dead ? u : undefined;
  }

  tileOf(x: number, y: number): number {
    const s = this.map.size;
    const tx = Math.max(0, Math.min(s - 1, x >> 8));
    const ty = Math.max(0, Math.min(s - 1, y >> 8));
    return ty * s + tx;
  }

  ground(x: number, y: number): number {
    return groundAt(this.map, x, y);
  }

  enemies(a: number, b: number): boolean {
    if (a === b) return false;
    const pa = this.state.players[a]!;
    const pb = this.state.players[b]!;
    return pa.team === 0 || pa.team !== pb.team;
  }

  hash(): string {
    return hashValue(this.state);
  }

  private reindex() {
    this.byId.clear();
    for (const u of this.state.units) this.byId.set(u.id, u);
  }

  // ---------------- команды ----------------

  apply(player: number, cmd: Command): CommandResult {
    if (!isCommand(cmd)) return { ok: false, error: 'error.badCommand' };
    const p = this.state.players[player];
    if (!p || p.defeated) return { ok: false, error: 'error.noPlayer' };
    if (cmd.type === 'kingAction') {
      const k = this.unit(p.king);
      if (!k?.hero || k.dead) return { ok: false, error: 'error.noKing' };
      return heroAction(this, k, cmd.action) ? { ok: true } : { ok: false, error: 'error.notNow' };
    }
    if (cmd.type === 'king' || cmd.type === 'kingControl' || cmd.type === 'kingAutopilot') {
      const k = this.unit(p.king);
      if (!k?.hero) return { ok: false, error: 'error.noKing' };
      if (cmd.type === 'kingControl') {
        k.hero.manual = cmd.manual;
        if (!cmd.manual) k.hero.moveMag = 0;
      } else if (cmd.type === 'kingAutopilot') k.hero.autopilot = cmd.mode;
      else if (k.hero.manual) heroInput(k, cmd.input, this.state.tick);
      return { ok: true };
    }
    const units = cmd.units.map((id) => this.unit(id)).filter((u): u is Unit => !!u && u.owner === player);
    // Короля под ручным управлением приказы не двигают
    const free = units.filter((u) => !u.hero?.manual);
    if (!free.length) return { ok: false, error: 'error.noUnits' };
    const size = this.map.size * FX - 1;
    switch (cmd.type) {
      case 'move':
      case 'patrol': {
        const x = Math.min(size, cmd.x);
        const y = Math.min(size, cmd.y);
        if (cmd.type === 'patrol') {
          for (const u of free)
            this.setOrder(u, { kind: 'patrol', ax: u.x, ay: u.y, bx: x, by: y, leg: 1 }, false);
          this.groupMove(free, x, y);
        } else if (cmd.queue && free.every((u) => u.order.kind !== 'idle')) {
          for (const u of free) u.queue.push({ kind: 'move', x, y, attack: !!cmd.attack });
        } else {
          for (const u of free) this.setOrder(u, { kind: 'move', x, y, attack: !!cmd.attack }, false);
          this.groupMove(free, x, y);
        }
        return { ok: true };
      }
      case 'attack': {
        const t = this.unit(cmd.target);
        if (!t || !this.enemies(player, t.owner)) return { ok: false, error: 'error.badTarget' };
        for (const u of free) {
          if (cmd.queue && u.order.kind !== 'idle') u.queue.push({ kind: 'attack', target: t.id });
          else this.setOrder(u, { kind: 'attack', target: t.id }, true);
        }
        return { ok: true };
      }
      case 'stop':
        for (const u of free) this.setOrder(u, { kind: 'idle' }, true);
        return { ok: true };
      case 'hold':
        for (const u of free) this.setOrder(u, { kind: 'hold' }, true);
        return { ok: true };
      case 'retreat': {
        const x = p.keepX * FX + FX / 2;
        const y = p.keepY * FX + FX / 2 + 3 * FX;
        for (const u of free) this.setOrder(u, { kind: 'move', x, y, attack: false }, true);
        this.groupMove(free, x, y);
        return { ok: true };
      }
      case 'follow': {
        const t = this.unit(cmd.target);
        if (!t || t.owner !== player) return { ok: false, error: 'error.badTarget' };
        const slots = formation(free.length, 0, 0, 0, FX + 40);
        free.forEach((u, k) => {
          // Свита держится позади и по бокам от цели
          this.setOrder(
            u,
            { kind: 'follow', target: t.id, dx: slots[k]![0] - 3 * FX, dy: slots[k]![1] },
            true,
          );
        });
        return { ok: true };
      }
    }
  }

  private setOrder(u: Unit, o: Order, clearQueue: boolean) {
    u.order = o;
    if (clearQueue) u.queue = [];
    u.target = o.kind === 'attack' ? o.target : 0;
    u.path = [];
    u.flow = -1;
    u.gx = u.x;
    u.gy = u.y;
    u.hx = u.x;
    u.hy = u.y;
  }

  /** Групповое перемещение: ячейки построения у цели, общее поле потока или A* для одиночки */
  private groupMove(units: Unit[], x: number, y: number) {
    const size = this.map.size;
    let goal = this.tileOf(x, y);
    goal = nearestPassable(this.costs, size, goal);
    if (goal < 0) return;
    // Построение лицом от центра группы к цели
    let cx = 0;
    let cy = 0;
    for (const u of units) {
      cx += u.x;
      cy += u.y;
    }
    cx = Math.trunc(cx / units.length);
    cy = Math.trunc(cy / units.length);
    const face = iatan2(y - cy, x - cx);
    const slots = formation(units.length, x, y, face, FX + 30);
    // Сопоставление: юниты и ячейки по боковой координате — строй не перекрещивается
    const side = (px: number, py: number) => -(px - cx) * isin(face) + (py - cy) * icos(face);
    const order = units
      .map((_, i) => i)
      .sort(
        (a, b) =>
          side(units[a]!.x, units[a]!.y) - side(units[b]!.x, units[b]!.y) || units[a]!.id - units[b]!.id,
      );
    const sorted = slots
      .map((_, i) => i)
      .sort((a, b) => side(slots[a]![0], slots[a]![1]) - side(slots[b]![0], slots[b]![1]) || a - b);
    order.forEach((ui, k) => {
      const u = units[ui]!;
      let [sx, sy] = slots[sorted[k]!]!;
      const t = nearestPassable(this.costs, size, this.tileOf(sx, sy), 4);
      if (t >= 0 && t !== this.tileOf(sx, sy)) {
        sx = (t % size) * FX + FX / 2;
        sy = ((t / size) | 0) * FX + FX / 2;
      }
      u.gx = sx;
      u.gy = sy;
      u.path = [];
      if (units.length >= 3) u.flow = goal;
      else {
        u.flow = -1;
        u.path = astar(this.costs, size, this.tileOf(u.x, u.y), this.tileOf(sx, sy));
      }
    });
    if (units.length >= 3) this.flowField(goal);
  }

  private flowField(goal: number): FlowField {
    let f = this.flows.get(goal);
    if (!f) {
      f = buildFlowField(this.costs, this.map.size, goal);
      if (this.flows.size >= 24) this.flows.delete(this.flows.keys().next().value!);
      this.flows.set(goal, f);
    }
    return f;
  }

  // ---------------- тик ----------------

  /** Один шаг симуляции; команды этого тика применяются в порядке (игрок, номер) */
  step(commands: TimedCommand[] = []): void {
    const st = this.state;
    this.events = [];
    for (const c of commands) this.apply(c.player, c.cmd);
    const n = st.units.length;
    if (this.xs.length < n) {
      this.xs = new Int32Array(n * 2);
      this.ys = new Int32Array(n * 2);
      this.alive = new Uint8Array(n * 2);
    }
    for (let i = 0; i < n; i++) {
      const u = st.units[i]!;
      this.xs[i] = u.x;
      this.ys[i] = u.y;
      this.alive[i] = u.dead ? 0 : 1;
    }
    this.grid.rebuild(this.xs, this.ys, this.alive, n);

    for (const u of st.units) {
      if (u.dead) continue;
      u.moving = false;
      if (u.cd > 0) u.cd--;
      if (u.strike && u.strike <= st.tick) this.resolveStrike(u);
      if (u.hero) {
        heroTick(this, u);
        if (u.hero.manual || u.hero.woundedUntil > st.tick) continue;
      }
      this.think(u);
    }
    this.separate();
    this.flyProjectiles();
    if (st.tick % TPS === 0) {
      for (const p of st.players) if (!p.isHuman && !p.defeated) botThink(this, p.id);
      this.checkVictory();
    }
    // Павшие исчезают через CORPSE_TICKS
    if (st.tick % TPS === 0) {
      const before = st.units.length;
      st.units = st.units.filter((u) => !u.dead || st.tick - u.dead < CORPSE_TICKS);
      if (st.units.length !== before) this.reindex();
    }
    st.tick++;
  }

  /** Решение юнита на тик: цель, приказ, движение */
  private think(u: Unit) {
    const st = this.state;
    const ut = unitType(u.type);
    const o = u.order;
    // Цель погибла или пропала
    if (u.target && !this.unit(u.target)) {
      u.target = 0;
      if (o.kind === 'attack') this.nextOrder(u);
    }
    // Поиск врага: раз в 4 тика (вразнобой по id), если приказ позволяет
    const autoEngage =
      o.kind === 'idle' ||
      o.kind === 'hold' ||
      o.kind === 'patrol' ||
      (o.kind === 'move' && o.attack) ||
      o.kind === 'follow' ||
      (u.hero && !u.hero.manual);
    if (!u.target && autoEngage && (st.tick + u.id) % 4 === 0) {
      const r = o.kind === 'hold' ? (ut.projectile ? ut.range : ut.range + ut.radius * 2 + FX / 2) : ut.sight;
      const t = this.nearestEnemy(u, r);
      if (t) {
        u.target = t.id;
        if (o.kind === 'idle') {
          u.hx = u.x;
          u.hy = u.y;
        }
      }
    }
    if (u.target) {
      const t = this.unit(u.target)!;
      // Поводок: в простое не уходить далеко от места
      if (o.kind === 'idle' && ilen(u.x - u.hx, u.y - u.hy) > LEASH) {
        u.target = 0;
        u.gx = u.hx;
        u.gy = u.hy;
        u.path = astar(this.costs, this.map.size, this.tileOf(u.x, u.y), this.tileOf(u.hx, u.hy));
        return;
      }
      if (this.engage(u, t, o.kind !== 'hold')) return;
      if (o.kind === 'hold') return;
    }
    switch (o.kind) {
      case 'idle':
      case 'hold':
        if (o.kind === 'idle' && ilen(u.gx - u.x, u.gy - u.y) > FX / 4)
          this.moveToward(u, u.gx, u.gy, ut.speed);
        break;
      case 'move':
        if (this.moveToward(u, u.gx, u.gy, ut.speed)) this.nextOrder(u);
        break;
      case 'patrol':
        if (this.moveToward(u, u.gx, u.gy, ut.speed)) {
          o.leg = o.leg ? 0 : 1;
          const [x, y] = o.leg ? [o.bx, o.by] : [o.ax, o.ay];
          u.gx = x;
          u.gy = y;
          u.path = astar(this.costs, this.map.size, this.tileOf(u.x, u.y), this.tileOf(x, y));
          u.flow = -1;
        }
        break;
      case 'follow': {
        const t = this.unit(o.target);
        if (!t) {
          this.nextOrder(u);
          break;
        }
        // Ячейка свиты поворачивается вместе с ведущим
        const c = icos(t.facing);
        const s = isin(t.facing);
        const gx = t.x + Math.trunc((o.dx * c - o.dy * s) / TRIG_ONE);
        const gy = t.y + Math.trunc((o.dx * s + o.dy * c) / TRIG_ONE);
        if (ilen(gx - u.x, gy - u.y) > FX / 2) {
          u.gx = gx;
          u.gy = gy;
          // Догоняют бегом, если отстали
          const far = ilen(gx - u.x, gy - u.y) > 4 * FX;
          this.steer(u, gx, gy, far ? Math.round(ut.speed * 1.3) : ut.speed);
        }
        break;
      }
      case 'attack':
        break;
    }
  }

  private nextOrder(u: Unit) {
    const next = u.queue.shift();
    if (!next) {
      const keep = { gx: u.gx, gy: u.gy };
      this.setOrder(u, { kind: 'idle' }, true);
      u.gx = keep.gx;
      u.gy = keep.gy;
      return;
    }
    this.setOrder(u, next, false);
    if (next.kind === 'move') this.groupMove([u], next.x, next.y);
  }

  /** Ближайший враг в радиусе r (по id при равенстве — детерминированно) */
  nearestEnemy(u: Unit, r: number): Unit | undefined {
    let best: Unit | undefined;
    let bestD = r * r + 1;
    this.grid.query(u.x, u.y, r, (i) => {
      const o = this.state.units[i]!;
      if (o.dead || !this.enemies(u.owner, o.owner)) return;
      if (o.hero && o.hero.woundedUntil > this.state.tick) return;
      const dx = o.x - u.x;
      const dy = o.y - u.y;
      const d = dx * dx + dy * dy;
      if (d < bestD || (d === bestD && best && o.id < best.id)) {
        bestD = d;
        best = o;
      }
    });
    return best;
  }

  /** Бой с целью: в досягаемости — удар или выстрел, иначе сближение. false — цель вне игры */
  private engage(u: Unit, t: Unit, chase: boolean): boolean {
    const ut = unitType(u.type);
    const tt = unitType(t.type);
    const d = ilen(t.x - u.x, t.y - u.y);
    // Высота: стрелок выше цели бьёт дальше (полтайла дальности за тайл высоты)
    const dz = this.ground(u.x, u.y) - this.ground(t.x, t.y);
    const reach = ut.projectile
      ? ut.range + Math.max(-2 * FX, Math.min(4 * FX, Math.trunc(dz / 2)))
      : ut.range + ut.radius + tt.radius;
    if (d <= reach) {
      this.face(u, iatan2(t.y - u.y, t.x - u.x));
      if (u.cd === 0 && !u.strike) {
        u.strike = this.state.tick + ut.windup;
        u.cd = ut.cooldown;
        u.anim = ANIM.attack;
        u.animAt = this.state.tick;
      }
      return true;
    }
    if (!chase) return false;
    this.steer(u, t.x, t.y, ut.speed);
    return true;
  }

  /** Удар или выстрел доходит до цели в момент окончания замаха */
  private resolveStrike(u: Unit) {
    u.strike = 0;
    if (u.hero?.manual) {
      heroStrike(this, u);
      return;
    }
    const t = this.unit(u.target);
    if (!t) return;
    const ut = unitType(u.type);
    const tt = unitType(t.type);
    if (ut.projectile) {
      this.shoot(u, t);
      return;
    }
    const d = ilen(t.x - u.x, t.y - u.y);
    if (d > ut.range + ut.radius + tt.radius + FX / 3) return; // увернулся
    let dmg = damage(ut, tt);
    dmg = Math.round(dmg * kingAura(this, u));
    // Высота: защитник выше — урон по нему меньше
    if (this.ground(t.x, t.y) - this.ground(u.x, u.y) > FX / 2) dmg = Math.round(dmg * 0.85);
    this.hurt(t, dmg, u);
  }

  /** Выстрел: стрела летит по дуге к точке прицела с разбросом, урон — при падении */
  private shoot(u: Unit, t: Unit) {
    const st = this.state;
    const ut = unitType(u.type);
    const d = ilen(t.x - u.x, t.y - u.y);
    const flight = Math.max(4, Math.trunc(d / ARROW_SPEED));
    // Упреждение по движению цели и разброс, растущий с дальностью
    const spread = Math.trunc(d / 22) + 20;
    const lead = t.moving ? flight : 0;
    const vx = t.moving ? Math.trunc((icos(t.facing) * unitType(t.type).speed) / TRIG_ONE) : 0;
    const vy = t.moving ? Math.trunc((isin(t.facing) * unitType(t.type).speed) / TRIG_ONE) : 0;
    const x1 = t.x + vx * lead + nextInt(st.rng, 2 * spread + 1) - spread;
    const y1 = t.y + vy * lead + nextInt(st.rng, 2 * spread + 1) - spread;
    const dmg = Math.round(ut.attack * kingAura(this, u));
    st.projectiles.push({
      id: st.nextId++,
      owner: u.owner,
      kind: ut.projectile!,
      x0: u.x,
      y0: u.y,
      z0: this.ground(u.x, u.y) + Math.round(FX * 0.75),
      x1,
      y1,
      z1: this.ground(x1, y1) + Math.round(FX * 0.45),
      t0: st.tick,
      t1: st.tick + flight,
      shooter: u.type,
      dmg,
    });
    this.events.push({ kind: 'shot', x: u.x, y: u.y });
  }

  private flyProjectiles() {
    const st = this.state;
    if (!st.projectiles.length) return;
    const keep: typeof st.projectiles = [];
    for (const p of st.projectiles) {
      if (p.t1 > st.tick) {
        keep.push(p);
        continue;
      }
      // Попадание в ближайшего врага у точки падения
      let hit: Unit | undefined;
      let best = (FX * 45) / 100;
      best *= best;
      this.grid.query(p.x1, p.y1, FX, (i) => {
        const o = st.units[i]!;
        if (o.dead || !this.enemies(p.owner, o.owner)) return;
        const dx = o.x - p.x1;
        const dy = o.y - p.y1;
        const dd = dx * dx + dy * dy;
        if (dd < best || (dd === best && hit && o.id < hit.id)) {
          best = dd;
          hit = o;
        }
      });
      if (hit) {
        const st2 = unitType(p.shooter);
        this.hurt(
          hit,
          damage(st2, unitType(hit.type), p.dmg, true),
          undefined,
          iatan2(p.y0 - p.y1, p.x0 - p.x1),
        );
      }
    }
    st.projectiles = keep;
  }

  /** Урон юниту; from — угол, откуда пришёл удар (для блока короля) */
  hurt(t: Unit, dmg: number, by?: Unit, from?: number) {
    const dir = from ?? (by ? iatan2(by.y - t.y, by.x - t.x) : t.facing);
    if (t.hero) dmg = heroIncoming(this, t, dmg, dir, by);
    if (dmg <= 0) return;
    t.hp -= dmg;
    this.events.push({ kind: 'hit', x: t.x, y: t.y });
    // Ответ: атакованный в простое бьёт обидчика
    if (by && !t.target && t.order.kind !== 'move') t.target = by.id;
    if (t.hp <= 0) this.kill(t);
  }

  /** Поражение: пал король (режим «поражение») или погибло войско и король выбыл; победа — последняя сторона */
  private checkVictory() {
    const st = this.state;
    if (st.winner >= 0) return;
    for (const p of st.players) {
      if (p.defeated) continue;
      const army = st.units.some((u) => u.owner === p.id && !u.dead && !u.hero);
      // Без войска держится, пока король в строю; ранен или пал — поражение
      const k = this.unit(p.king);
      const kingUp = !!k && !k.dead && k.hero!.woundedUntil <= st.tick;
      if (!army && !kingUp) p.defeated = true;
    }
    const alive = st.players.filter((p) => !p.defeated);
    const sides = new Set(alive.map((p) => (p.team ? -p.team : p.id)));
    // Победитель — первый выживший игрок победившей стороны (его союзники тоже победили)
    if (sides.size <= 1) st.winner = alive[0]?.id ?? -2;
  }

  kill(t: Unit) {
    if (t.hero && this.state.settings.kingDeath !== 'defeat') {
      // Король не гибнет насовсем: ранение или возвращение в крепость (раздел 7)
      const p = this.state.players[t.owner]!;
      t.hp = 1;
      t.hero.woundedUntil = this.state.tick + 45 * TPS;
      t.hero.manual = false;
      t.target = 0;
      t.x = p.keepX * FX + FX / 2;
      t.y = p.keepY * FX + FX / 2 + 3 * FX;
      t.order = { kind: 'idle' };
      t.gx = t.x;
      t.gy = t.y;
      t.anim = ANIM.die;
      t.animAt = this.state.tick;
      return;
    }
    t.hp = 0;
    t.dead = this.state.tick;
    t.anim = ANIM.die;
    t.animAt = this.state.tick;
    t.strike = 0;
    this.events.push({ kind: 'death', x: t.x, y: t.y });
    if (t.hero) this.state.players[t.owner]!.defeated = true;
  }

  private face(u: Unit, a: number) {
    const d = angleDiff(a, u.facing);
    const turn = 320;
    u.facing = (u.facing + Math.max(-turn, Math.min(turn, d)) + ANGLES) % ANGLES;
  }

  /** Движение к точке по полю потока, пути A* или напрямую. true — пришёл */
  private moveToward(u: Unit, gx: number, gy: number, speed: number): boolean {
    const d = ilen(gx - u.x, gy - u.y);
    if (d <= Math.max(24, speed)) {
      if (d > 0 && this.costs[this.tileOf(gx, gy)]) {
        u.x = gx;
        u.y = gy;
      }
      u.path = [];
      return true;
    }
    const size = this.map.size;
    let wx = gx;
    let wy = gy;
    const here = this.tileOf(u.x, u.y);
    // Недалеко и путь свободен — напрямую, иначе по полю потока или A*
    const direct = d < 16 * FX && walkable(this.costs, size, u.x, u.y, gx, gy);
    if (!direct) {
      if (u.flow >= 0) {
        const f = this.flowField(u.flow);
        let next = flowNext(f, this.costs, size, here);
        // Взгляд на шаг вперёд, если прямой проход свободен — путь плавнее
        if (next >= 0) {
          const n2 = flowNext(f, this.costs, size, next);
          if (
            n2 >= 0 &&
            walkable(this.costs, size, u.x, u.y, (n2 % size) * FX + FX / 2, ((n2 / size) | 0) * FX + FX / 2)
          )
            next = n2;
          wx = (next % size) * FX + FX / 2;
          wy = ((next / size) | 0) * FX + FX / 2;
        } else if (f.dist[here] !== 0) {
          // Поле не ведёт отсюда (недостижимо) — A*
          u.flow = -1;
          u.path = astar(this.costs, size, here, this.tileOf(gx, gy));
        }
      } else {
        if (!u.path.length && here !== this.tileOf(gx, gy))
          u.path = astar(this.costs, size, here, this.tileOf(gx, gy));
        while (u.path.length && u.path[0] === here) u.path.shift();
        // Пропуск промежуточных точек, если до следующей видно напрямую
        while (u.path.length > 1) {
          const n1 = u.path[1]!;
          if (
            !walkable(this.costs, size, u.x, u.y, (n1 % size) * FX + FX / 2, ((n1 / size) | 0) * FX + FX / 2)
          )
            break;
          u.path.shift();
        }
        if (u.path.length) {
          const n0 = u.path[0]!;
          wx = (n0 % size) * FX + FX / 2;
          wy = ((n0 / size) | 0) * FX + FX / 2;
        } else if (!walkable(this.costs, size, u.x, u.y, gx, gy)) return true; // пути нет — стоим
      }
    }
    this.steer(u, wx, wy, speed);
    return false;
  }

  /** Шаг к точке с учётом местности; упёрся — скольжение вдоль препятствия */
  steer(u: Unit, wx: number, wy: number, speed: number) {
    const dx = wx - u.x;
    const dy = wy - u.y;
    const d = ilen(dx, dy);
    if (d === 0) return;
    const tileCost = this.costs[this.tileOf(u.x, u.y)] || 10;
    const sp = Math.max(4, Math.trunc((speed * 10) / tileCost));
    const step = Math.min(sp, d);
    const mx = Math.trunc((dx * step) / d);
    const my = Math.trunc((dy * step) / d);
    this.face(u, iatan2(dy, dx));
    this.tryMove(u, mx, my);
  }

  /** Перемещение с проверкой проходимости тайлов */
  tryMove(u: Unit, mx: number, my: number): boolean {
    const nx = u.x + mx;
    const ny = u.y + my;
    if (this.passableAt(nx, ny)) {
      u.x = nx;
      u.y = ny;
      u.moving = true;
      return true;
    }
    if (mx && this.passableAt(u.x + mx, u.y)) {
      u.x += mx;
      u.moving = true;
      return true;
    }
    if (my && this.passableAt(u.x, u.y + my)) {
      u.y += my;
      u.moving = true;
      return true;
    }
    return false;
  }

  passableAt(x: number, y: number): boolean {
    const lim = this.map.size * FX;
    return x >= 0 && y >= 0 && x < lim && y < lim && this.costs[this.tileOf(x, y)]! > 0;
  }

  /** Бойцы не проходят друг сквозь друга: попарное расталкивание соседей */
  private separate() {
    const st = this.state;
    const n = st.units.length;
    for (let i = 0; i < n; i++) {
      const a = st.units[i]!;
      if (a.dead) continue;
      const ra = unitType(a.type).radius;
      this.grid.query(a.x, a.y, ra * 2 + 120, (j) => {
        if (j <= i) return;
        const b = st.units[j]!;
        if (b.dead) return;
        const rb = unitType(b.type).radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = ra + rb;
        if (Math.abs(dx) >= min || Math.abs(dy) >= min) return;
        let d = ilen(dx, dy);
        if (d >= min) return;
        let ux = dx;
        let uy = dy;
        if (d === 0) {
          // Совпали: разводим по id детерминированно
          ux = ((a.id * 37) % 7) - 3 || 1;
          uy = ((b.id * 53) % 7) - 3 || 1;
          d = ilen(ux, uy);
        }
        const push = Math.trunc((min - d) / 2) + 1;
        // Стоящий уступает идущему меньше: тяжёлый конь толкает сильнее
        const wa = a.moving ? 1 : 2;
        const wb = b.moving ? 1 : 2;
        const pa = Math.trunc((push * 2 * wb) / (wa + wb));
        const pb = Math.trunc((push * 2 * wa) / (wa + wb));
        if (!a.hero?.manual || b.hero?.manual)
          this.tryMove(a, -Math.trunc((ux * pa) / d), -Math.trunc((uy * pa) / d));
        this.tryMove(b, Math.trunc((ux * pb) / d), Math.trunc((uy * pb) / d));
      });
    }
  }
}

/** Ячейки построения: широкая линия рядами, центр в (x, y), фронт по углу face */
export function formation(n: number, x: number, y: number, face: number, gap: number): [number, number][] {
  const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * 2.5))));
  const rows = Math.ceil(n / cols);
  const c = icos(face);
  const s = isin(face);
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const col = k % cols;
    const lat = Math.trunc((col - (inRow - 1) / 2) * gap);
    const dep = Math.trunc((-row + (rows - 1) / 2) * gap);
    // Фронт — вдоль face, лат — перпендикуляр
    out.push([
      x + Math.trunc((dep * c - lat * s) / TRIG_ONE),
      y + Math.trunc((dep * s + lat * c) / TRIG_ONE),
    ]);
  }
  return out;
}

/** Применение ввода короля (используется и в Sim.apply) */
function heroInput(k: Unit, input: KingInput, tick: number) {
  const h = k.hero!;
  h.moveDir = input.moveDir;
  h.moveMag = input.moveMag;
  h.sprint = input.sprint;
  if (input.block && !h.block) h.blockAt = tick;
  h.block = input.block && !h.mounted && h.stunUntil <= tick;
  k.facing = input.facing;
  if (input.dodge && !h.mounted && h.dodgeUntil <= tick && h.stamina >= 25) {
    h.dodgeUntil = tick + HERO.dodgeTicks;
    h.dodgeDir = input.moveMag > 0 ? input.moveDir : (input.facing + ANGLES / 2) % ANGLES;
    h.stamina -= 25;
    k.anim = ANIM.dodge;
    k.animAt = tick;
  }
  const cost = heroAttackCost(input.attack === 2);
  if (input.attack && !k.strike && k.cd === 0 && h.stunUntil <= tick && !h.block && h.stamina >= cost) {
    h.heavy = input.attack === 2;
    h.stamina -= cost;
    h.combo = h.comboUntil >= tick ? (h.combo % 3) + 1 : 1;
    k.anim = h.heavy ? ANIM.heavy : ANIM.attack;
    k.animAt = tick;
    k.strike = tick + (h.heavy ? 14 : 6);
    k.cd = h.heavy ? 22 : 10;
  }
}
