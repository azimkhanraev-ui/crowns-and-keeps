import { FX } from './fixed';

/** Тиков в секунду (фиксированный шаг симуляции) */
export const TPS = 20;
/** Тайлы в секунду → единицы FX за тик */
const speed = (tilesPerSec: number) => Math.round((tilesPerSec * FX) / TPS);
const tiles = (t: number) => Math.round(t * FX);
const secs = (s: number) => Math.round(s * TPS);

export type UnitClass = 'infantry' | 'ranged' | 'cavalry' | 'hero' | 'civilian';

export interface UnitType {
  id: string;
  cls: UnitClass;
  hp: number;
  /** Урон удара или выстрела */
  attack: number;
  /** Броня от ударов и от стрел, проценты */
  armorMelee: number;
  armorPierce: number;
  /** Дальность атаки (FX): ближний бой — досягаемость сверх радиусов */
  range: number;
  /** Перезарядка, тики */
  cooldown: number;
  /** Замах: тиков от начала удара до попадания */
  windup: number;
  speed: number;
  /** Радиус тела (FX) */
  radius: number;
  /** Дальность обзора (FX) */
  sight: number;
  projectile?: 'arrow' | 'bolt';
  /** Множители урона против классов (контрсистема) */
  bonus?: Partial<Record<UnitClass, number>>;
  /** Доля брони цели, которую пробивает удар (арбалет против брони) */
  pierce?: number;
}

export const UNIT_TYPES = {
  spearman: {
    id: 'spearman',
    cls: 'infantry',
    hp: 100,
    attack: 11,
    armorMelee: 20,
    armorPierce: 25,
    range: tiles(0.55),
    cooldown: secs(1.4),
    windup: secs(0.45),
    speed: speed(1.7),
    radius: tiles(0.28),
    sight: tiles(8),
    bonus: { cavalry: 2.6 },
  },
  swordsman: {
    id: 'swordsman',
    cls: 'infantry',
    hp: 140,
    attack: 16,
    armorMelee: 40,
    armorPierce: 45,
    range: tiles(0.35),
    cooldown: secs(1.3),
    windup: secs(0.4),
    speed: speed(1.4),
    radius: tiles(0.3),
    sight: tiles(8),
  },
  archer: {
    id: 'archer',
    cls: 'ranged',
    hp: 70,
    attack: 9,
    armorMelee: 5,
    armorPierce: 10,
    range: tiles(11),
    cooldown: secs(2),
    windup: secs(0.6),
    speed: speed(1.8),
    radius: tiles(0.26),
    sight: tiles(13),
    projectile: 'arrow',
  },
  crossbowman: {
    id: 'crossbowman',
    cls: 'ranged',
    hp: 85,
    attack: 15,
    armorMelee: 15,
    armorPierce: 25,
    range: tiles(9),
    cooldown: secs(3.4),
    windup: secs(0.5),
    speed: speed(1.5),
    radius: tiles(0.27),
    sight: tiles(11),
    projectile: 'bolt',
    pierce: 0.6,
  },
  knight: {
    id: 'knight',
    cls: 'cavalry',
    hp: 220,
    attack: 20,
    armorMelee: 40,
    armorPierce: 40,
    range: tiles(0.5),
    cooldown: secs(1.5),
    windup: secs(0.35),
    speed: speed(3.4),
    radius: tiles(0.45),
    sight: tiles(9),
    bonus: { ranged: 1.6 },
  },
  /** Король: герой, сильнее бойца, но не отряда (D8). Боевой стиль правителя — этап M9 */
  king: {
    id: 'king',
    cls: 'hero',
    hp: 600,
    attack: 26,
    armorMelee: 45,
    armorPierce: 50,
    range: tiles(0.6),
    cooldown: secs(0.9),
    windup: secs(0.3),
    speed: speed(2.0),
    radius: tiles(0.32),
    sight: tiles(12),
  },
} as const satisfies Record<string, UnitType>;

export type UnitTypeId = keyof typeof UNIT_TYPES;
export const UNIT_TYPE_IDS = Object.keys(UNIT_TYPES) as UnitTypeId[];
export const unitType = (id: UnitTypeId): UnitType => UNIT_TYPES[id];
/** Числовой код типа для снимков (порядок фиксирован) */
export const UNIT_CODE: Record<UnitTypeId, number> = Object.fromEntries(
  UNIT_TYPE_IDS.map((id, i) => [id, i]),
) as Record<UnitTypeId, number>;

/** Урон удара a по b с учётом брони, пробития и бонусов (целое ≥ 1) */
export function damage(a: UnitType, b: UnitType, base = a.attack, ranged = !!a.projectile): number {
  const armor = ranged ? b.armorPierce : b.armorMelee;
  const eff = armor * (1 - (a.pierce ?? 0));
  const mult = a.bonus?.[b.cls] ?? 1;
  return Math.max(1, Math.round(base * mult * (1 - eff / 100)));
}
