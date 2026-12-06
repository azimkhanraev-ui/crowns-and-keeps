/// <reference lib="webworker" />
import {
  ANGLES,
  FX,
  HERO,
  Sim,
  TPS,
  UNIT_CODE,
  UNIT_TYPES,
  ilen,
  type Command,
  type TimedCommand,
} from '@ck/shared';
import type { FromWorker, HeroHud, ToWorker } from './protocol';
import { FLAG, PROJ_STRIDE, SNAP_STRIDE, S } from '../render/units';

/** Симуляция партии в отдельном потоке (DESIGN.md D5): 20 тиков в секунду × скорость партии */
const post = (m: FromWorker, transfer: Transferable[] = []) =>
  (self as DedicatedWorkerGlobalScope).postMessage(m, transfer);

let sim: Sim | null = null;
let paused = false;
let pending: Command[] = [];
let acc = 0;
let last = 0;
let tickMs = 1000 / TPS;
const HUMAN = 0;
const RAD = (Math.PI * 2) / ANGLES;

function snapshot() {
  const s = sim!;
  const st = s.state;
  const units = new Float32Array(st.units.length * SNAP_STRIDE);
  st.units.forEach((u, i) => {
    const o = i * SNAP_STRIDE;
    units[o + S.id] = u.id;
    units[o + S.owner] = u.owner;
    units[o + S.type] = UNIT_CODE[u.type];
    units[o + S.x] = u.x / FX;
    units[o + S.y] = s.ground(u.x, u.y) / FX;
    units[o + S.z] = u.y / FX;
    units[o + S.facing] = u.facing * RAD;
    units[o + S.anim] = u.anim;
    units[o + S.age] = (st.tick - u.animAt) / TPS;
    units[o + S.hp] = u.hp / UNIT_TYPES[u.type].hp;
    units[o + S.moving] = u.moving ? 1 : 0;
    let f = 0;
    if (u.hero) {
      f |= FLAG.hero;
      if (u.hero.manual) f |= FLAG.manual;
      if (u.hero.block) f |= FLAG.block;
      if (u.hero.woundedUntil > st.tick) f |= FLAG.wounded;
      if (u.hero.mounted) f |= FLAG.mounted;
      if (u.hero.rallyUntil > st.tick) f |= FLAG.rally;
    }
    units[o + S.flags] = f;
  });
  const projectiles = new Float32Array(st.projectiles.length * PROJ_STRIDE);
  st.projectiles.forEach((p, i) => {
    const o = i * PROJ_STRIDE;
    projectiles.set(
      [
        p.x0 / FX,
        p.z0 / FX,
        p.y0 / FX,
        p.x1 / FX,
        p.z1 / FX,
        p.y1 / FX,
        p.t0,
        p.t1,
        p.kind === 'bolt' ? 1 : 0,
      ],
      o,
    );
  });
  let hero: HeroHud | null = null;
  const me = st.players[HUMAN]!;
  const k = s.unit(me.king);
  if (k?.hero) {
    let near = 0;
    for (const u of st.units)
      if (u.owner === HUMAN && !u.dead && !u.hero && ilen(u.x - k.x, u.y - k.y) <= HERO.auraRadius) near++;
    hero = {
      id: k.id,
      hp: k.hp,
      maxHp: UNIT_TYPES.king.hp,
      stamina: k.hero.stamina,
      manual: k.hero.manual,
      wounded: Math.max(0, (k.hero.woundedUntil - st.tick) / TPS),
      near,
      x: k.x / FX,
      y: s.ground(k.x, k.y) / FX,
      z: k.y / FX,
      facing: k.facing * RAD,
      mounted: k.hero.mounted,
      rally: Math.max(0, (k.hero.rallyUntil - st.tick) / TPS),
      rallyCd: Math.max(0, (k.hero.rallyReady - st.tick) / TPS),
      restCd: Math.max(0, (k.hero.restReady - st.tick) / TPS),
      nearKeep: ilen(k.x - (me.keepX * FX + FX / 2), k.y - (me.keepY * FX + FX / 2)) <= HERO.restRadius,
    };
  }
  post(
    {
      t: 'frame',
      tick: st.tick,
      tickMs,
      units,
      projectiles,
      hero,
      events: s.events,
      winner: st.winner,
      won: st.winner === HUMAN || (st.winner >= 0 && !s.enemies(HUMAN, st.winner)),
    },
    [units.buffer, projectiles.buffer],
  );
}

function loop() {
  if (!sim) return;
  const now = performance.now();
  const dt = now - last;
  last = now;
  if (paused) return;
  acc += dt;
  let steps = 0;
  while (acc >= tickMs && steps < 4) {
    const cmds: TimedCommand[] = pending.map((cmd) => ({ tick: sim!.state.tick, player: HUMAN, cmd }));
    pending = [];
    sim.step(cmds);
    acc -= tickMs;
    steps++;
  }
  if (acc > tickMs * 4) acc = 0; // не догоняем после долгой паузы вкладки
  if (steps) snapshot();
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  try {
    if (msg.t === 'start') {
      const t0 = performance.now();
      sim = Sim.create(msg.settings);
      tickMs = 1000 / TPS / (msg.settings.speed || 1);
      post({ t: 'map', map: sim.map, players: sim.state.players, ms: performance.now() - t0 });
      last = performance.now();
      setInterval(loop, 4);
    } else if (msg.t === 'cmd') pending.push(msg.cmd);
    else if (msg.t === 'pause') paused = msg.on;
  } catch (err) {
    post({ t: 'error', message: String(err) });
  }
};
