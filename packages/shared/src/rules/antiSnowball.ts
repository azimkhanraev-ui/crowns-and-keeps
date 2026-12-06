import type { Effect } from '../data/civTypes';
import type { Era } from '../data/eras';

/**
 * Защита от «снежного кома» (docs/CIVS.md, раздел 6). Чистые правила без состояния: их вызывают
 * системы партии (стабильность, дипломатия ботов, исследования) и модельный турнир.
 */
export const ANTI_SNOWBALL = {
  /** Порог лидерства по очкам и по суше, после которого против лидера собирается коалиция */
  coalitionScore: 0.35,
  coalitionLand: 0.3,
  /** Наибольшая прибавка к силе участникам союза против лидера (растёт с перевесом, V18) */
  coalitionBonus: 0.1,
  /** Усталость от войны: стабильность −1 за каждые столько ходов войны… */
  wearinessTurns: 10,
  /** …и −1 за каждые столько потерянных отрядов */
  wearinessLosses: 4,
  /** Перенапряжение: стабильность −1 за каждый город сверх нормы эпохи */
  overextensionPerCity: 1,
  /** Догоняющая наука: технология дешевле на столько за каждого игрока, который её уже знает… */
  catchUpPerKnower: 0.05,
  /** …но не больше чем на столько */
  catchUpMax: 0.25,
} as const;

/** Сколько городов держава держит без перенапряжения в каждой эпохе */
export const CITY_NORM: Record<Era, number> = { 1: 4, 2: 6, 3: 8, 4: 10, 5: 12, 6: 14 };

/** Процентные надбавки к усталости и перенапряжению из бонусов и штрафов пары */
function pctOf(effects: readonly Effect[], k: 'warWeariness' | 'overextension'): number {
  return effects.reduce((s, e) => (e.k === k ? s + e.pct : s), 0);
}
/** Правило «overextension» из каталога — то же, что +50% к перенапряжению */
function overextensionRule(effects: readonly Effect[]): number {
  return effects.some((e) => e.k === 'rule' && e.id === 'overextension') ? 50 : 0;
}

/** Против кого собирается коалиция: индекс лидера или −1 */
export function coalitionTarget(scores: readonly number[], land: readonly number[] = []): number {
  const total = scores.reduce((a, b) => a + b, 0);
  const totalLand = land.reduce((a, b) => a + b, 0);
  let best = -1;
  scores.forEach((s, i) => {
    const byScore = total > 0 && s / total > ANTI_SNOWBALL.coalitionScore;
    const byLand = totalLand > 0 && (land[i] ?? 0) / totalLand > ANTI_SNOWBALL.coalitionLand;
    if ((byScore || byLand) && (best < 0 || s > scores[best]!)) best = i;
  });
  return best;
}

/** Штраф стабильности от усталости от войны (≥ 0) */
export function warWeariness(turnsAtWar: number, unitsLost: number, effects: readonly Effect[] = []): number {
  const base =
    Math.floor(turnsAtWar / ANTI_SNOWBALL.wearinessTurns) +
    Math.floor(unitsLost / ANTI_SNOWBALL.wearinessLosses);
  return Math.round(base * (1 + pctOf(effects, 'warWeariness') / 100) * 10) / 10;
}

/** Штраф стабильности от перенапряжения (≥ 0) */
export function overextension(cities: number, era: Era, effects: readonly Effect[] = []): number {
  const over = Math.max(0, cities - CITY_NORM[era]);
  const pct = pctOf(effects, 'overextension') + overextensionRule(effects);
  return Math.round(over * ANTI_SNOWBALL.overextensionPerCity * (1 + pct / 100) * 10) / 10;
}

/** Множитель стоимости технологии: дешевле, если её уже знают другие (1 — без скидки) */
export function catchUpCost(knownByOthers: number): number {
  return 1 - Math.min(ANTI_SNOWBALL.catchUpMax, knownByOthers * ANTI_SNOWBALL.catchUpPerKnower);
}
