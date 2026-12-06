import { FX, ilen } from './fixed';
import type { Sim } from './sim';
import type { Unit } from './state';
import { TPS } from './units';

/**
 * Простой противник до полноценного ИИ (этап M7): защищает крепость, а к сроку, зависящему
 * от сложности, ведёт всё войско на ближайшего врага и добивает его волнами.
 * Решает раз в секунду и только командами — как живой игрок.
 */
const ATTACK_AT = { peasant: 300, knight: 170, king: 90 } as const;
const DEFEND_RADIUS = 22 * FX;

export function botThink(sim: Sim, me: number) {
  const st = sim.state;
  const p = st.players[me]!;
  const slot = st.settings.players[me];
  const tick = st.tick;
  if (tick < st.settings.peaceSeconds * TPS) return;
  const army: Unit[] = [];
  const foes: Unit[] = [];
  for (const u of st.units) {
    if (u.dead) continue;
    if (u.owner === me) {
      if (!u.hero) army.push(u);
    } else if (sim.enemies(me, u.owner)) foes.push(u);
  }
  if (!army.length || !foes.length) return;
  const keepX = p.keepX * FX + FX / 2;
  const keepY = p.keepY * FX + FX / 2;
  const idle = army.filter((u) => u.order.kind === 'idle' && !u.target).map((u) => u.id);
  // Защита: враг у крепости — свободные бойцы идут навстречу
  let threat: Unit | null = null;
  let threatD = DEFEND_RADIUS;
  for (const f of foes) {
    const d = ilen(f.x - keepX, f.y - keepY);
    if (d < threatD) {
      threatD = d;
      threat = f;
    }
  }
  if (threat) {
    if (idle.length) sim.apply(me, { type: 'move', units: idle, x: threat.x, y: threat.y, attack: true });
    return;
  }
  const at = ATTACK_AT[slot?.difficulty ?? 'knight'] * TPS;
  if (tick < at || tick % (6 * TPS) !== 0 || !idle.length) return;
  // Наступление: на ближайшее скопление врагов (центр их войска у ближайшего врага)
  let cx = 0;
  let cy = 0;
  let n = 0;
  for (const u of army) {
    cx += u.x;
    cy += u.y;
    n++;
  }
  cx = Math.trunc(cx / n);
  cy = Math.trunc(cy / n);
  let target = foes[0]!;
  let best = Infinity;
  for (const f of foes) {
    const d = ilen(f.x - cx, f.y - cy);
    if (d < best) {
      best = d;
      target = f;
    }
  }
  sim.apply(me, { type: 'move', units: idle, x: target.x, y: target.y, attack: true });
}
