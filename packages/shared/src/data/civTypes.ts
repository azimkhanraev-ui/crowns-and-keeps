import type { CoatOfArms } from '../heraldry';
import type { Era, Localized } from './eras';

/**
 * Типы данных держав и правителей. Файлы — `data/civs/*.json`; схема zod — `civSchema.ts`
 * (только тесты и скрипты). Цены эффектов — `budget.ts`.
 */

export type Resource =
  'food' | 'production' | 'gold' | 'science' | 'culture' | 'influence' | 'wood' | 'stone' | 'iron';

/** Слоты боевых юнитов: уникальный юнит всегда занимает слот базового */
export type UnitSlot = 'infantry' | 'cavalry' | 'ranged' | 'siege' | 'naval';

export type CostTarget =
  | 'buildings'
  | 'units'
  | 'techs'
  | 'wonders'
  | 'settlers'
  | 'admin'
  | 'walls'
  | 'mercenaries'
  | 'upgrades'
  | UnitSlot;

export type CombatTarget = 'all' | UnitSlot;
export type MoveTarget = 'land' | 'civilian' | UnitSlot;
export type Archetype = 'conqueror' | 'builder' | 'scholar' | 'merchant' | 'diplomat' | 'seafarer';
export const ARCHETYPES: readonly Archetype[] = [
  'conqueror',
  'builder',
  'scholar',
  'merchant',
  'diplomat',
  'seafarer',
];

/** Эффект державы/правителя. `eras` — когда действует (по умолчанию всю партию). */
export type Effect = (
  | { k: 'yield'; res: Resource; pct: number }
  | { k: 'cost'; what: CostTarget; pct: number }
  | { k: 'upkeep'; what: 'units' | 'buildings'; pct: number }
  | { k: 'combat'; vs: CombatTarget; pct: number; mode?: 'attack' | 'defense' }
  | { k: 'moves'; who: MoveTarget; add: number }
  | { k: 'vision'; add: number }
  | { k: 'stability'; add: number }
  | { k: 'trade'; pct: number }
  | { k: 'warWeariness'; pct: number }
  | { k: 'overextension'; pct: number }
  | { k: 'rule'; id: string }
) & { eras?: [Era, Era] };

export interface Trait {
  id: string;
  name: Localized;
  text: Localized;
  effects: Effect[];
}

export interface UnitStats {
  attack: number;
  defense: number;
  hp: number;
  moves: number;
  range: number;
  vision: number;
  cost: number;
  upkeep: number;
}

export interface UniqueUnit {
  id: string;
  name: Localized;
  text: Localized;
  /** id базового юнита, которого заменяет */
  replaces: string;
  stats: UnitStats;
  abilities: string[];
}

/** Эффект здания (на уровне города) */
export type BuildingEffect =
  | { k: 'flat'; res: Resource; n: number }
  | { k: 'cityPct'; res: Resource; pct: number }
  | { k: 'stability'; n: number }
  | { k: 'defense'; n: number }
  | { k: 'xp'; who: UnitSlot | 'all'; n: number }
  | { k: 'train'; who: UnitSlot | 'all'; pct: number }
  | { k: 'tradeRoutes'; n: number }
  | { k: 'rule'; id: string };

export interface UniqueBuilding {
  id: string;
  name: Localized;
  text: Localized;
  /** id обычного здания, которое заменяет */
  replaces: string;
  cost: number;
  effects: BuildingEffect[];
}

export interface Edict {
  id: string;
  name: Localized;
  text: Localized;
  /** Перезарядка в ходах */
  cooldown: number;
  /** Сколько ходов действуют постоянные эффекты (0 — только разовые) */
  duration: number;
  effects: Effect[];
  /** Разовые эффекты при объявлении: id из RULES (kind 'instant') */
  instant: string[];
}

export interface LeaderAi {
  /** Веса 0..10 */
  economy: number;
  science: number;
  war: number;
  expansion: number;
  navy: number;
  diplomacy: number;
  /** Когда объявлять указ: 'war' | 'peace' | 'growth' | 'crisis' */
  edictWhen: 'war' | 'peace' | 'growth' | 'crisis';
  /** Любимые цели: 'neighbor' | 'weakest' | 'leader' | 'coast' | 'rich' */
  targets: string[];
  /** Как применять уникальный юнит */
  uniqueUnitUse: 'spearhead' | 'defense' | 'raids' | 'siege' | 'escort' | 'sea';
}

export interface Leader {
  id: string;
  name: Localized;
  /** Годы жизни/правления, как в справочнике */
  years: Localized;
  title: Localized;
  archetypes: Archetype[];
  /** Пик силы: диапазон эпох */
  peak: [Era, Era];
  difficulty: 1 | 2 | 3;
  history: Localized;
  bonus: Trait;
  penalty?: Trait;
  edict: Edict;
  uniqueUnit?: UniqueUnit;
  uniqueBuilding?: UniqueBuilding;
  goodAgainst: Localized;
  weakAgainst: Localized;
  ai?: LeaderAi;
  /** Короткие реплики правителя */
  lines?: Record<LineKey, Localized>;
}

/** Реплики: приветствие, объявление войны, мир, поражение */
export const LINE_KEYS = ['greeting', 'war', 'peace', 'defeat'] as const;
export type LineKey = (typeof LINE_KEYS)[number];

export interface CivEvent {
  id: string;
  title: Localized;
  text: Localized;
  /** В каких эпохах событие может случиться */
  eras: [Era, Era];
  /** Варианты выбора: эффекты — на N ходов */
  options: { text: Localized; effects: Effect[]; turns: number }[];
}

export interface CivDef {
  id: string;
  name: Localized;
  color: string;
  arms: CoatOfArms;
  history: Localized;
  bonuses: [Trait, Trait];
  penalty: Trait;
  uniqueUnit: UniqueUnit;
  uniqueBuilding: UniqueBuilding;
  leaders: Leader[];
  events?: CivEvent[];
}

/** Пара «держава + правитель» с учётом замен юнита/здания правителем */
export interface CivPick {
  civ: CivDef;
  leader: Leader;
}

export function pickUnit(p: CivPick): UniqueUnit {
  return p.leader.uniqueUnit ?? p.civ.uniqueUnit;
}
export function pickBuilding(p: CivPick): UniqueBuilding {
  return p.leader.uniqueBuilding ?? p.civ.uniqueBuilding;
}
