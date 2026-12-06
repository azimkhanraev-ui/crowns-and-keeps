import { ANGLES, FX, TRIG_ONE, angleDiff, iatan2, icos, ilen, isin } from './fixed';
import type { Sim } from './sim';
import { ANIM, type HeroState, type Unit } from './state';
import { TPS, damage, unitType } from './units';

/**
 * Король как герой (раздел 7): выносливость, бег, блок и парирование, уклонение, серия ударов,
 * сильный удар сбивает с ног, аура лидерства. Баланс (D8): побеждает 3–5 бойцов, но не отряд.
 */
export const HERO = {
  staminaMax: 100,
  regen: 0.7,
  sprintCost: 0.55,
  sprintMul: 1.6,
  dodgeTicks: 8,
  dodgeMul: 3,
  lightCost: 8,
  heavyCost: 20,
  /** Блок спереди (±75°) гасит 80% урона; выносливость тратится на каждый принятый удар */
  blockArc: Math.round((75 / 360) * ANGLES),
  blockKeep: 0.2,
  /** Парирование: блок, поднятый за столько тиков до удара, отражает его и оглушает врага */
  parryTicks: 5,
  stunTicks: 20,
  /** Аура: свои бойцы в радиусе бьют сильнее */
  auraRadius: 10 * FX,
  auraBonus: 1.15,
  woundedTicks: 45 * TPS,
  /** Конь: быстрее, но без блока и уклонения; копья бьют всадника сильнее */
  mountTicks: TPS,
  mountedMul: 1.8,
  mountedSpearMul: 1.5,
  /** Боевой клич: аура сильнее и шире на 10 с, перезарядка 60 с */
  rallyTicks: 10 * TPS,
  rallyCooldown: 60 * TPS,
  rallyBonus: 1.3,
  rallyRadius: 14 * FX,
  /** Отдых у крепости: +35% здоровья и полная выносливость, раз в 30 с */
  restRadius: 7 * FX,
  restCooldown: 30 * TPS,
} as const;

export function newHero(): HeroState {
  return {
    stamina: HERO.staminaMax,
    manual: false,
    block: false,
    dodgeUntil: 0,
    dodgeDir: 0,
    moveDir: 0,
    moveMag: 0,
    sprint: false,
    combo: 0,
    comboUntil: 0,
    heavy: false,
    stunUntil: 0,
    woundedUntil: 0,
    autopilot: 'army',
    blockAt: 0,
    mounted: false,
    mountUntil: 0,
    rallyUntil: 0,
    rallyReady: 0,
    restReady: 0,
  };
}

/** Множитель урона бойца от ауры своего короля */
export function kingAura(sim: Sim, u: Unit): number {
  if (u.hero) return 1;
  const p = sim.state.players[u.owner];
  const k = p && sim.unit(p.king);
  if (!k || k.dead || k.hero!.woundedUntil > sim.state.tick) return 1;
  const rally = k.hero!.rallyUntil > sim.state.tick;
  const d = ilen(k.x - u.x, k.y - u.y);
  if (rally && d <= HERO.rallyRadius) return HERO.rallyBonus;
  return d <= HERO.auraRadius ? HERO.auraBonus : 1;
}

/** Каждый тик: выносливость, ранение, ручное движение или автопилот */
export function heroTick(sim: Sim, k: Unit) {
  const h = k.hero!;
  const tick = sim.state.tick;
  const ut = unitType(k.type);
  if (h.woundedUntil > tick) {
    // Лечится в крепости и возвращается с полным здоровьем
    k.hp = Math.min(ut.hp, k.hp + Math.ceil(ut.hp / HERO.woundedTicks));
    if (h.woundedUntil === tick + 1) k.hp = ut.hp;
    return;
  }
  const busy = h.block || (h.sprint && h.moveMag > 0) || h.dodgeUntil > tick;
  if (!busy) h.stamina = Math.min(HERO.staminaMax, h.stamina + HERO.regen);
  if (h.block && k.anim !== ANIM.block && !k.strike) {
    k.anim = ANIM.block;
    k.animAt = tick;
  } else if (!h.block && k.anim === ANIM.block) {
    k.anim = ANIM.idle;
    k.animAt = tick;
  }
  if (!h.manual) {
    autopilot(sim, k);
    return;
  }
  if (h.stunUntil > tick) return;
  // Уклонение: рывок в сторону
  if (h.dodgeUntil > tick) {
    const sp = ut.speed * HERO.dodgeMul;
    sim.tryMove(
      k,
      Math.trunc((icos(h.dodgeDir) * sp) / TRIG_ONE),
      Math.trunc((isin(h.dodgeDir) * sp) / TRIG_ONE),
    );
    return;
  }
  if (h.moveMag > 0) {
    let sp = Math.trunc((ut.speed * h.moveMag) / 255);
    if (h.mounted) sp = Math.trunc(sp * HERO.mountedMul);
    if (h.mountUntil > tick) sp = 0;
    if (h.block) sp = Math.trunc(sp / 2);
    else if (h.sprint && h.stamina > 1) {
      sp = Math.trunc(sp * HERO.sprintMul);
      h.stamina = Math.max(0, h.stamina - HERO.sprintCost);
    }
    if (k.strike) sp = Math.trunc(sp / 3); // во время удара почти стоит
    const tileCost = sim.costs[sim.tileOf(k.x, k.y)] || 10;
    sp = Math.max(1, Math.trunc((sp * 10) / tileCost));
    sim.tryMove(
      k,
      Math.trunc((icos(h.moveDir) * sp) / TRIG_ONE),
      Math.trunc((isin(h.moveDir) * sp) / TRIG_ONE),
    );
  }
}

/** Автопилот: у крепости, со своей армией или во главе отряда */
function autopilot(sim: Sim, k: Unit) {
  if (k.order.kind !== 'idle' || k.target) return;
  const h = k.hero!;
  const p = sim.state.players[k.owner]!;
  let gx = p.keepX * FX + FX / 2;
  let gy = p.keepY * FX + FX / 2 + 3 * FX;
  if (h.autopilot !== 'keep') {
    // Центр своей армии
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const u of sim.state.units)
      if (u.owner === k.owner && !u.dead && !u.hero) {
        sx += u.x;
        sy += u.y;
        n++;
      }
    if (n) {
      gx = Math.trunc(sx / n);
      gy = Math.trunc(sy / n);
    }
  }
  // Держит место, обновляя точку возврата (поводок)
  k.hx = gx;
  k.hy = gy;
  if (ilen(gx - k.x, gy - k.y) > (h.autopilot === 'lead' ? 1 : 3) * FX) {
    k.gx = gx;
    k.gy = gy;
  } else {
    k.gx = k.x;
    k.gy = k.y;
  }
}

/** Входящий урон по королю: уклонение, парирование, блок */
export function heroIncoming(sim: Sim, k: Unit, dmg: number, from: number, by?: Unit): number {
  const h = k.hero!;
  const tick = sim.state.tick;
  if (h.woundedUntil > tick || h.dodgeUntil > tick) return 0;
  const front = Math.abs(angleDiff(from, k.facing)) <= HERO.blockArc;
  if (h.block && front) {
    if (by && tick - h.blockAt <= HERO.parryTicks) {
      // Парирование: удар отражён, враг оглушён
      by.cd = Math.max(by.cd, HERO.stunTicks);
      by.anim = ANIM.hit;
      by.animAt = tick;
      return 0;
    }
    h.stamina -= Math.round(dmg * 0.6) + 4;
    if (h.stamina <= 0) {
      // Блок пробит: выносливость кончилась, король оглушён
      h.stamina = 0;
      h.block = false;
      h.stunUntil = tick + HERO.stunTicks;
      k.anim = ANIM.hit;
      k.animAt = tick;
      return dmg;
    }
    return Math.max(1, Math.round(dmg * HERO.blockKeep));
  }
  if (h.mounted && by?.type === 'spearman') dmg = Math.round(dmg * HERO.mountedSpearMul);
  // Удар конницы на скаку сбивает с ног (всадника — нет)
  if (!h.mounted && by && unitType(by.type).cls === 'cavalry' && by.moving) {
    h.stunUntil = tick + Math.round(HERO.stunTicks * 0.6);
    k.anim = ANIM.hit;
    k.animAt = tick;
  }
  return dmg;
}

/** Удар короля под ручным управлением: дуга перед ним, до 3 (сильный — 4) врагов */
export function heroStrike(sim: Sim, k: Unit) {
  const h = k.hero!;
  const ut = unitType(k.type);
  const arc = Math.round(((h.heavy ? 80 : 60) / 360) * ANGLES);
  const reach = ut.range + ut.radius + Math.round(FX * (h.heavy ? 0.5 : 0.3));
  const hits: { u: Unit; d: number }[] = [];
  sim.state.units.forEach((u) => {
    if (u.dead || !sim.enemies(k.owner, u.owner)) return;
    const dx = u.x - k.x;
    const dy = u.y - k.y;
    if (Math.abs(dx) > reach + FX || Math.abs(dy) > reach + FX) return;
    const d = ilen(dx, dy) - unitType(u.type).radius;
    if (d > reach) return;
    if (Math.abs(angleDiff(iatan2(dy, dx), k.facing)) > arc) return;
    hits.push({ u, d });
  });
  hits.sort((a, b) => a.d - b.d || a.u.id - b.u.id);
  const mult = h.heavy ? 2.2 : h.combo === 3 ? 1.5 : 1;
  for (const { u } of hits.slice(0, h.heavy ? 4 : 3)) {
    const dmg = Math.round(damage(ut, unitType(u.type)) * mult);
    sim.hurt(u, dmg, k, iatan2(k.y - u.y, k.x - u.x));
    // Сильный удар сбивает обычного бойца с ног
    if (h.heavy && !u.hero && !u.dead) {
      u.cd = Math.max(u.cd, 16);
      u.strike = 0;
      u.anim = ANIM.hit;
      u.animAt = sim.state.tick;
    }
  }
  h.comboUntil = sim.state.tick + 12;
}

/** Ручной удар короля тратит выносливость */
export function heroAttackCost(heavy: boolean): number {
  return heavy ? HERO.heavyCost : HERO.lightCost;
}

/** Действие короля (F — конь, Q — клич, E — отдых); false — сейчас нельзя */
export function heroAction(sim: Sim, k: Unit, action: 'mount' | 'rally' | 'rest'): boolean {
  const h = k.hero!;
  const tick = sim.state.tick;
  if (h.woundedUntil > tick || h.stunUntil > tick) return false;
  if (action === 'mount') {
    if (h.mountUntil > tick || k.strike) return false;
    h.mounted = !h.mounted;
    h.mountUntil = tick + HERO.mountTicks;
    h.block = false;
    return true;
  }
  if (action === 'rally') {
    if (h.rallyReady > tick) return false;
    h.rallyUntil = tick + HERO.rallyTicks;
    h.rallyReady = tick + HERO.rallyCooldown;
    sim.events.push({ kind: 'rally', x: k.x, y: k.y });
    return true;
  }
  const p = sim.state.players[k.owner]!;
  const kx = p.keepX * FX + FX / 2;
  const ky = p.keepY * FX + FX / 2;
  if (h.restReady > tick || ilen(k.x - kx, k.y - ky) > HERO.restRadius) return false;
  const max = unitType(k.type).hp;
  k.hp = Math.min(max, k.hp + Math.round(max * 0.35));
  h.stamina = HERO.staminaMax;
  h.restReady = tick + HERO.restCooldown;
  return true;
}
