import { ERAS, GAME_LENGTHS, erasIn, type Era, type GameLength } from './eras';
import {
  pickBuilding,
  type BuildingEffect,
  type CivPick,
  type Edict,
  type Effect,
  type Resource,
  type UnitStats,
} from './civTypes';

/**
 * Бюджет очков (docs/CIVS.md, раздел 3). Всё в «очках за эпоху»:
 * эффект, действующий в эпохах [a, b], стоит цену × (b − a + 1).
 */

export const BUDGET_PER_ERA = 10;
export const BUDGET_TOTAL = BUDGET_PER_ERA * ERAS.length;
/** Допуск полного бюджета */
export const BUDGET_TOLERANCE = 0.02;
/** Допуск для коротких длин партии */
export const MODE_TOLERANCE = 0.1;
/** Пик должен быть заметен: max P ≥ PEAK_MIN × среднее */
export const PEAK_MIN = 1.1;
/** Обязательный штраф возвращает не меньше стольких очков */
export const PENALTY_MIN = 6;

export type RadarAxis = 'war' | 'economy' | 'science' | 'diplomacy' | 'culture' | 'navy';
export const RADAR_AXES: readonly RadarAxis[] = ['war', 'economy', 'science', 'diplomacy', 'culture', 'navy'];

const YIELD_RATE: Record<Resource, number> = {
  food: 0.2,
  production: 0.25,
  science: 0.2,
  gold: 0.15,
  culture: 0.12,
  influence: 0.12,
  wood: 0.1,
  iron: 0.1,
  stone: 0.08,
};
const YIELD_AXIS: Record<Resource, RadarAxis> = {
  food: 'economy',
  production: 'economy',
  gold: 'economy',
  wood: 'economy',
  stone: 'economy',
  iron: 'war',
  science: 'science',
  culture: 'culture',
  influence: 'diplomacy',
};
/** Цена 1% скидки */
const COST_RATE: Record<string, number> = {
  buildings: 0.15,
  units: 0.15,
  techs: 0.2,
  wonders: 0.08,
  settlers: 0.08,
  admin: 0.1,
  walls: 0.04,
  mercenaries: 0.05,
  upgrades: 0.05,
  infantry: 0.06,
  cavalry: 0.06,
  ranged: 0.05,
  siege: 0.05,
  naval: 0.05,
};
const COST_AXIS: Record<string, RadarAxis> = {
  buildings: 'economy',
  units: 'war',
  techs: 'science',
  wonders: 'culture',
  settlers: 'economy',
  admin: 'diplomacy',
  walls: 'war',
  mercenaries: 'war',
  upgrades: 'war',
  infantry: 'war',
  cavalry: 'war',
  ranged: 'war',
  siege: 'war',
  naval: 'navy',
};
const COMBAT_RATE: Record<string, number> = {
  all: 0.25,
  infantry: 0.08,
  cavalry: 0.08,
  ranged: 0.08,
  siege: 0.05,
  naval: 0.05,
};
const MOVE_RATE: Record<string, number> = {
  land: 5,
  infantry: 3,
  cavalry: 3,
  ranged: 2,
  siege: 1.5,
  naval: 2,
  civilian: 1,
};

/**
 * Особые правила — «стиль игры». kind 'passive' — цена за эпоху; 'instant' — разовый эффект
 * указа, цена за эпоху при объявлении раз в 10 ходов. Отрицательная цена — штраф.
 */
export interface RuleDef {
  cost: number;
  axis: RadarAxis;
  kind: 'passive' | 'instant';
  /** Что делает (для справочника) */
  ru: string;
}
export const RULES: Record<string, RuleDef> = {
  fortifiedCamps: { cost: 2, axis: 'war', kind: 'passive', ru: 'отряды укрепляются за один ход' },
  roads: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'дороги строятся вдвое быстрее, движение по ним дешевле',
  },
  colonyCities: { cost: 2, axis: 'economy', kind: 'passive', ru: 'новые города основываются с населением 2' },
  tolerance: {
    cost: 2,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'покорённые города не бунтуют, мятежники слабее',
  },
  governors: {
    cost: 1.5,
    axis: 'diplomacy',
    kind: 'passive',
    ru: '+1 наместник: дальние города управляются без штрафа',
  },
  mercenariesAnywhere: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'наёмников можно нанять в любом городе',
  },
  raids: { cost: 2, axis: 'war', kind: 'passive', ru: 'разорение и набеги приносят двойную добычу' },
  vassalLevies: { cost: 2, axis: 'diplomacy', kind: 'passive', ru: 'вассалы присылают ополчение' },
  conqueredArtisans: {
    cost: 2.5,
    axis: 'economy',
    kind: 'passive',
    ru: '«Мастера Самарканда»: захваченный город отправляет ремесленников в столицу (+золото и наука)',
  },
  desertNative: {
    cost: 1,
    axis: 'economy',
    kind: 'passive',
    ru: 'пустыня не даёт штрафов, оазисы приносят больше',
  },
  forestAndWinter: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'леса и зима не замедляют, тундра кормит',
  },
  greekFire: { cost: 1, axis: 'navy', kind: 'passive', ru: 'корабли поджигают противника: урон по соседним' },
  longships: {
    cost: 1.5,
    axis: 'navy',
    kind: 'passive',
    ru: 'сухопутные отряды выходят в море без верфи и высаживаются без штрафа',
  },
  wool: { cost: 1, axis: 'economy', kind: 'passive', ru: 'пастбища приносят +1 золота' },
  chivalry: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'рыцарские ордена: кавалерия набирает опыт вдвое быстрее',
  },
  engineers: { cost: 1.5, axis: 'war', kind: 'passive', ru: 'осадные машины строятся на месте, без обоза' },
  steppeMobility: {
    cost: 2,
    axis: 'war',
    kind: 'passive',
    ru: 'конница не тратит ход на смену местности и переправу',
  },
  houseOfTrade: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'торговые пути не прерываются войной третьих стран',
  },
  lagoon: { cost: 1, axis: 'war', kind: 'passive', ru: 'прибрежные города получают +50% к защите' },
  // Штрафы
  overextension: {
    cost: -2,
    axis: 'economy',
    kind: 'passive',
    ru: 'каждый город сверх нормы эпохи снижает стабильность вдвое сильнее',
  },
  heirCrisis: {
    cost: -2.5,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'после смерти правителя — 10 ходов смуты',
  },
  conqueredUnrest: {
    cost: -2,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'покорённые города нестабильны вдвое дольше',
  },
  smallLand: {
    cost: -1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'города дальше 6 клеток от моря растут медленнее',
  },
  noLightInfantry: { cost: -1, axis: 'war', kind: 'passive', ru: 'нет ополчения из городов' },
  // Разовые эффекты указов
  instantMilitia: { cost: 2, axis: 'war', kind: 'instant', ru: 'в каждом городе появляется отряд ополчения' },
  instantEureka: {
    cost: 2,
    axis: 'science',
    kind: 'instant',
    ru: 'мгновенное озарение в текущей технологии',
  },
  instantRelations: {
    cost: 1.5,
    axis: 'diplomacy',
    kind: 'instant',
    ru: 'отношения со всеми соседями улучшаются',
  },
  instantTribute: { cost: 1.5, axis: 'economy', kind: 'instant', ru: 'вассалы платят двойную дань' },
  instantHeal: { cost: 1, axis: 'war', kind: 'instant', ru: 'все отряды восстанавливают здоровье' },
};

/** Цена эффекта за одну эпоху действия и ось радара */
export function effectRate(e: Effect): { cost: number; axis: RadarAxis } {
  switch (e.k) {
    case 'yield':
      return { cost: YIELD_RATE[e.res] * e.pct, axis: YIELD_AXIS[e.res] };
    case 'cost':
      // Скидка (pct < 0) — бонус
      return { cost: -(COST_RATE[e.what] ?? 0) * e.pct, axis: COST_AXIS[e.what] ?? 'economy' };
    case 'upkeep':
      return {
        cost: -(e.what === 'units' ? 0.1 : 0.06) * e.pct,
        axis: e.what === 'units' ? 'war' : 'economy',
      };
    case 'combat': {
      const r = (COMBAT_RATE[e.vs] ?? 0) * (e.mode ? 0.6 : 1);
      return { cost: r * e.pct, axis: e.vs === 'naval' ? 'navy' : 'war' };
    }
    case 'moves':
      return {
        cost: (MOVE_RATE[e.who] ?? 0) * e.add,
        axis: e.who === 'naval' ? 'navy' : e.who === 'civilian' ? 'economy' : 'war',
      };
    case 'vision':
      return { cost: 1 * e.add, axis: 'war' };
    case 'stability':
      return { cost: 1.5 * e.add, axis: 'diplomacy' };
    case 'trade':
      return { cost: 0.12 * e.pct, axis: 'economy' };
    case 'warWeariness':
      return { cost: -0.04 * e.pct, axis: 'war' };
    case 'overextension':
      return { cost: -0.05 * e.pct, axis: 'economy' };
    case 'rule': {
      const r = RULES[e.id];
      return { cost: r && r.kind === 'passive' ? r.cost : 0, axis: r?.axis ?? 'economy' };
    }
  }
}

const activeIn = (e: { eras?: [Era, Era] }, era: Era) => !e.eras || (era >= e.eras[0] && era <= e.eras[1]);

/** Множитель указа: игрок выбирает удачный момент */
export const EDICT_TIMING = 1.25;

/** Цена указа за эпоху, когда он доступен */
export function edictRate(ed: Edict, era: Era): { cost: number; byAxis: Partial<Record<RadarAxis, number>> } {
  const byAxis: Partial<Record<RadarAxis, number>> = {};
  let cost = 0;
  const add = (axis: RadarAxis, c: number) => {
    byAxis[axis] = (byAxis[axis] ?? 0) + c;
    cost += c;
  };
  for (const e of ed.effects) {
    if (!activeIn(e, era)) continue;
    const r = effectRate(e);
    add(r.axis, ((r.cost * ed.duration) / ed.cooldown) * EDICT_TIMING);
  }
  for (const id of ed.instant) {
    const r = RULES[id];
    if (r && r.kind === 'instant') add(r.axis, (r.cost * 10) / ed.cooldown);
  }
  return { cost, byAxis };
}

export const UNIQUE_UNIT_RATE = 3;
export const UNIQUE_BUILDING_RATE = 2;

export interface PowerReport {
  /** P(e) для эпох I..VI (индекс 0 = эпоха I) */
  curve: number[];
  total: number;
  /** Очки по осям радара за всю партию */
  radar: Record<RadarAxis, number>;
  /** Очки штрафов (отрицательные) по пакетам */
  penaltyCivil: number;
  penaltyLeader: number;
}

/** Кривая силы пары «держава + правитель». unitEra/buildingEra — эпохи заменяемых базовых. */
export function powerOf(p: CivPick, unitEra: Era, buildingEra: Era, unitNaval: boolean): PowerReport {
  const curve = ERAS.map(() => 0);
  const radar = Object.fromEntries(RADAR_AXES.map((a) => [a, 0])) as Record<RadarAxis, number>;
  const put = (era: Era, axis: RadarAxis, c: number) => {
    curve[era - 1]! += c;
    radar[axis] += c;
  };
  const traits = [
    ...p.civ.bonuses,
    p.civ.penalty,
    p.leader.bonus,
    ...(p.leader.penalty ? [p.leader.penalty] : []),
  ];
  let penaltyCivil = 0;
  let penaltyLeader = 0;
  for (const era of ERAS) {
    for (const t of traits)
      for (const e of t.effects) {
        if (!activeIn(e, era)) continue;
        const r = effectRate(e);
        put(era, r.axis, r.cost);
        if (t === p.civ.penalty) penaltyCivil += r.cost;
        if (t === p.leader.penalty) penaltyLeader += r.cost;
      }
    for (const [axis, c] of Object.entries(edictRate(p.leader.edict, era).byAxis))
      put(era, axis as RadarAxis, c);
    if (era === unitEra || era === unitEra + 1) put(era, unitNaval ? 'navy' : 'war', UNIQUE_UNIT_RATE);
    if (era >= buildingEra) put(era, buildingAxis(pickBuilding(p).effects), UNIQUE_BUILDING_RATE);
  }
  return { curve, total: curve.reduce((a, b) => a + b, 0), radar, penaltyCivil, penaltyLeader };
}

function buildingAxis(effects: BuildingEffect[]): RadarAxis {
  const score: Partial<Record<RadarAxis, number>> = {};
  for (const e of effects) {
    const axis: RadarAxis =
      e.k === 'flat' || e.k === 'cityPct'
        ? YIELD_AXIS[e.res]
        : e.k === 'stability'
          ? 'diplomacy'
          : e.k === 'tradeRoutes'
            ? 'economy'
            : e.k === 'rule'
              ? 'economy'
              : (e.k === 'xp' || e.k === 'train') && e.who === 'naval'
                ? 'navy'
                : 'war';
    score[axis] = (score[axis] ?? 0) + buildingEffectScore(e);
  }
  return (Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0] as RadarAxis) ?? 'economy';
}

/** Пиковые эпохи кривой (в пределах 1% от максимума) */
export function peakEras(curve: number[]): Era[] {
  const max = Math.max(...curve);
  return ERAS.filter((e) => curve[e - 1]! >= max * 0.99);
}

export type PeakProfile = 'early' | 'mid' | 'late';
export function profileOf(peak: [Era, Era]): PeakProfile {
  const mid = (peak[0] + peak[1]) / 2;
  return mid <= 2 ? 'early' : mid <= 4 ? 'mid' : 'late';
}

/** Правитель доступен в длине партии, если его пик пересекается с её эпохами */
export function leaderInLength(peak: [Era, Era], len: GameLength): boolean {
  const g = GAME_LENGTHS[len];
  return peak[1] >= g.from && peak[0] <= g.to;
}

/** Сумма кривой по эпохам длины партии и её норма */
export function modeArea(curve: number[], len: GameLength): { area: number; norm: number } {
  const g = GAME_LENGTHS[len];
  const eras = erasIn(g.from, g.to);
  return { area: eras.reduce((s, e) => s + curve[e - 1]!, 0), norm: BUDGET_PER_ERA * eras.length };
}

// ---------- Юниты и здания ----------

/** Способности юнитов и их вклад в формулу */
export const UNIT_ABILITIES: Record<string, { score: number; ru: string }> = {
  vsCity: { score: 8, ru: '+50% против городов и стен' },
  antiCavalry: { score: 8, ru: '+50% против кавалерии' },
  amphibious: { score: 6, ru: 'высадка с моря без штрафа' },
  noRetreat: { score: 5, ru: 'не отступает: сражается до конца, +25% в защите при ранении' },
  skirmish: { score: 6, ru: 'после атаки может отойти' },
  twoShots: { score: 10, ru: 'стреляет дважды за ход' },
  greekFire: { score: 6, ru: 'атака задевает соседний корабль' },
  heal: { score: 6, ru: 'восстанавливает здоровье даже в походе' },
  charge: { score: 6, ru: '+30% в атаке после движения' },
  fortify: { score: 5, ru: 'укрепляется мгновенно' },
  mercenary: { score: 3, ru: 'можно нанять за золото в любом городе' },
  terror: { score: 6, ru: 'соседние враги теряют 10% силы' },
  volley: { score: 6, ru: 'первая атака в бою — без ответного удара' },
  mobileGuns: { score: 6, ru: 'может стрелять после движения' },
};

export function unitScore(s: UnitStats, abilities: readonly string[]): number {
  const ab = abilities.reduce((a, id) => a + (UNIT_ABILITIES[id]?.score ?? 0), 0);
  return (
    3 * s.attack +
    3 * s.defense +
    0.1 * s.hp +
    8 * s.moves +
    6 * s.range +
    2 * s.vision -
    0.5 * s.cost -
    5 * s.upkeep +
    ab
  );
}
export const UNIT_TOLERANCE = 0.05;

/** Особые правила зданий */
export const BUILDING_RULES: Record<string, { score: number; ru: string }> = {
  quickBuild: { score: 0.8, ru: 'строится вдвое быстрее' },
  freeUnit: { score: 1.5, ru: 'при постройке даёт бесплатный отряд' },
  astronomy: { score: 1, ru: 'технологии эпохи открываются на 10% дешевле' },
};

const FLAT_RATE: Record<Resource, number> = {
  food: 1,
  production: 1.2,
  gold: 0.8,
  science: 1,
  culture: 0.8,
  influence: 0.8,
  wood: 0.6,
  stone: 0.6,
  iron: 0.7,
};

export function buildingEffectScore(e: BuildingEffect): number {
  switch (e.k) {
    case 'flat':
      return FLAT_RATE[e.res] * e.n;
    case 'cityPct':
      return (e.res === 'production' ? 0.12 : 0.1) * e.pct;
    case 'stability':
      return 1.5 * e.n;
    case 'defense':
      return 0.4 * e.n;
    case 'xp':
      return (e.who === 'all' ? 0.25 : 0.1) * e.n;
    case 'train':
      return (e.who === 'all' ? 0.12 : 0.05) * e.pct;
    case 'tradeRoutes':
      return 3 * e.n;
    case 'rule':
      return BUILDING_RULES[e.id]?.score ?? 0;
  }
}
export const buildingScore = (effects: readonly BuildingEffect[]) =>
  effects.reduce((a, e) => a + buildingEffectScore(e), 0);
export const BUILDING_TOLERANCE = 0.1;
