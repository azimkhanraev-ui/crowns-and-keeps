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
  /** Что делает */
  ru: string;
  en: string;
}
export const RULES: Record<string, RuleDef> = {
  fortifiedCamps: {
    cost: 2,
    axis: 'war',
    kind: 'passive',
    ru: 'отряды укрепляются за один ход',
    en: 'units fortify in a single turn',
  },
  roads: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'дороги строятся вдвое быстрее, движение по ним дешевле',
    en: 'roads are built twice as fast and cost less to travel',
  },
  colonyCities: {
    cost: 2,
    axis: 'economy',
    kind: 'passive',
    ru: 'новые города основываются с населением 2',
    en: 'new cities are founded with population 2',
  },
  tolerance: {
    cost: 2,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'покорённые города не бунтуют, мятежники слабее',
    en: 'conquered cities do not revolt; rebels are weaker',
  },
  governors: {
    cost: 1.5,
    axis: 'diplomacy',
    kind: 'passive',
    ru: '+1 наместник: дальние города управляются без штрафа',
    en: '+1 governor: distant cities are run without penalty',
  },
  mercenariesAnywhere: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'наёмников можно нанять в любом городе',
    en: 'mercenaries can be hired in any city',
  },
  raids: {
    cost: 2,
    axis: 'war',
    kind: 'passive',
    ru: 'разорение и набеги приносят двойную добычу',
    en: 'pillage and raids bring double loot',
  },
  vassalLevies: {
    cost: 2,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'вассалы присылают ополчение',
    en: 'vassals send levies',
  },
  conqueredArtisans: {
    cost: 2.5,
    axis: 'economy',
    kind: 'passive',
    ru: '«Мастера Самарканда»: захваченный город отправляет ремесленников в столицу (+золото и наука)',
    en: "'Masters of Samarkand': a captured city sends artisans to the capital (+gold and science)",
  },
  desertNative: {
    cost: 1,
    axis: 'economy',
    kind: 'passive',
    ru: 'пустыня не даёт штрафов, оазисы приносят больше',
    en: 'deserts carry no penalty; oases yield more',
  },
  forestAndWinter: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'леса и зима не замедляют, тундра кормит',
    en: 'forests and winter do not slow you; tundra yields food',
  },
  greekFire: {
    cost: 1,
    axis: 'navy',
    kind: 'passive',
    ru: 'корабли поджигают противника: урон по соседним',
    en: 'ships set enemies ablaze, damaging adjacent ones',
  },
  longships: {
    cost: 1.5,
    axis: 'navy',
    kind: 'passive',
    ru: 'сухопутные отряды выходят в море без верфи и высаживаются без штрафа',
    en: 'land units embark without a shipyard and land without penalty',
  },
  wool: {
    cost: 1,
    axis: 'economy',
    kind: 'passive',
    ru: 'пастбища приносят +1 золота',
    en: 'pastures give +1 gold',
  },
  chivalry: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'рыцарские ордена: кавалерия набирает опыт вдвое быстрее',
    en: 'knightly orders: cavalry gains experience twice as fast',
  },
  engineers: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'осадные машины строятся на месте, без обоза',
    en: 'siege engines are built on site, without a baggage train',
  },
  steppeMobility: {
    cost: 2,
    axis: 'war',
    kind: 'passive',
    ru: 'конница не тратит ход на смену местности и переправу',
    en: 'cavalry loses no moves to terrain changes or river crossings',
  },
  houseOfTrade: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'торговые пути не прерываются войной третьих стран',
    en: "trade routes are not cut by other nations' wars",
  },
  lagoon: {
    cost: 1,
    axis: 'war',
    kind: 'passive',
    ru: 'прибрежные города получают +50% к защите',
    en: 'coastal cities get +50% defence',
  },
  riverFloods: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'разливы рек: клетки у реки дают +1 еды',
    en: 'river floods: river tiles give +1 food',
  },
  standardization: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'единые меры: здание, уже построенное в другом городе, строится на 20% быстрее',
    en: 'common standards: a building already built in another city is built 20% faster',
  },
  siegeMasters: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'осада города длится на 1 ход меньше',
    en: 'sieges last one turn less',
  },
  tradingCompanies: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'торговые компании: заморские пути дают +2 золота',
    en: 'trading companies: overseas routes give +2 gold',
  },
  overseasColonies: {
    cost: 2,
    axis: 'economy',
    kind: 'passive',
    ru: 'города на других континентах растут на 25% быстрее',
    en: 'cities on other continents grow 25% faster',
  },
  leveeEnMasse: {
    cost: 2,
    axis: 'war',
    kind: 'passive',
    ru: 'массовый призыв: пехоту можно мгновенно набрать за золото',
    en: 'mass levy: infantry can be raised instantly for gold',
  },
  drill: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'муштра: пехота получает повышения вдвое быстрее',
    en: 'drill: infantry earns promotions twice as fast',
  },
  armyReforms: {
    cost: 2,
    axis: 'war',
    kind: 'passive',
    ru: 'реформы армии: в первые 10 ходов эпохи улучшение отрядов бесплатно',
    en: 'army reforms: upgrading units is free for the first 10 turns of an era',
  },
  brigades: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'бригады: соседние свои отряды дают +10% вместо +5%',
    en: 'brigades: adjacent friendly units give +10% instead of +5%',
  },
  castleTowns: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'города с замком дают отряд ополчения раз в 15 ходов',
    en: 'cities with a castle raise a militia unit every 15 turns',
  },
  freeMarkets: {
    cost: 1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'свободные рынки: торговые пути внутри державы дают +1 золота',
    en: 'free markets: domestic trade routes give +1 gold',
  },
  monumentalBuilders: {
    cost: 1.5,
    axis: 'culture',
    kind: 'passive',
    ru: 'чудо, строящееся в столице, приносит +2 культуры за ход',
    en: 'a wonder under construction in the capital gives +2 culture per turn',
  },
  royalRoad: {
    cost: 1.5,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'Царская дорога: столица и наместничества соединены, бунты гаснут вдвое быстрее',
    en: 'Royal Road: the capital and provinces are linked; unrest dies down twice as fast',
  },
  elephantCorps: {
    cost: 1.5,
    axis: 'war',
    kind: 'passive',
    ru: 'слоны: кавалерия пугает врага, соседние враги −5% к силе',
    en: 'elephants: cavalry unnerves the enemy, adjacent enemies −5% strength',
  },
  // Штрафы
  overextension: {
    cost: -2,
    axis: 'economy',
    kind: 'passive',
    ru: 'каждый город сверх нормы эпохи снижает стабильность вдвое сильнее',
    en: 'each city beyond the era norm lowers stability twice as much',
  },
  heirCrisis: {
    cost: -2.5,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'после смерти правителя — 10 ходов смуты',
    en: "after the ruler's death — 10 turns of turmoil",
  },
  conqueredUnrest: {
    cost: -2,
    axis: 'diplomacy',
    kind: 'passive',
    ru: 'покорённые города нестабильны вдвое дольше',
    en: 'conquered cities stay unstable twice as long',
  },
  smallLand: {
    cost: -1.5,
    axis: 'economy',
    kind: 'passive',
    ru: 'города дальше 6 клеток от моря растут медленнее',
    en: 'cities more than 6 tiles from the sea grow slower',
  },
  noLightInfantry: {
    cost: -1,
    axis: 'war',
    kind: 'passive',
    ru: 'нет ополчения из городов',
    en: 'no militia from cities',
  },
  // Разовые эффекты указов
  instantMilitia: {
    cost: 2,
    axis: 'war',
    kind: 'instant',
    ru: 'в каждом городе появляется отряд ополчения',
    en: 'every city raises a militia unit',
  },
  instantEureka: {
    cost: 2,
    axis: 'science',
    kind: 'instant',
    ru: 'мгновенное озарение в текущей технологии',
    en: 'an instant breakthrough in the current technology',
  },
  instantRelations: {
    cost: 1.5,
    axis: 'diplomacy',
    kind: 'instant',
    ru: 'отношения со всеми соседями улучшаются',
    en: 'relations with all neighbours improve',
  },
  instantTribute: {
    cost: 1.5,
    axis: 'economy',
    kind: 'instant',
    ru: 'вассалы платят двойную дань',
    en: 'vassals pay double tribute',
  },
  instantHeal: {
    cost: 1,
    axis: 'war',
    kind: 'instant',
    ru: 'все отряды восстанавливают здоровье',
    en: 'all units heal',
  },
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

/**
 * Ценность варианта события: постоянные эффекты × число ходов + мгновенные правила × 10
 * (как у указов: мгновенное правило стоит своих очков за 10 ходов перезарядки).
 */
export function eventOptionValue(o: { effects: readonly Effect[]; turns: number }): number {
  let v = 0;
  for (const e of o.effects) {
    const r = e.k === 'rule' ? RULES[e.id] : undefined;
    if (r?.kind === 'instant') v += r.cost * 10;
    else v += effectRate(e).cost * o.turns;
  }
  return Math.round(v * 100) / 100;
}
/** Варианты одного события равноценны: max ≤ EVENT_OPTION_SPREAD × min; каждый в пределах EVENT_VALUE */
export const EVENT_OPTION_SPREAD = 1.35;
export const EVENT_VALUE: readonly [number, number] = [10, 40];

/**
 * Выравнивающий коэффициент длины партии: норма / сумма силы пары в эпохах партии.
 * Пара может отклоняться от нормы на ±MODE_TOLERANCE; коэффициент (0.9–1.1) масштабирует её
 * бонусы в этой партии, чтобы площадь под кривой была ровно равной (docs/CIVS.md, V17).
 */
export function lengthBalance(curve: readonly number[], len: GameLength): number {
  const { area, norm } = modeArea([...curve], len);
  return area > 0 ? Math.round((norm / area) * 1000) / 1000 : 1;
}
