import type { UnitSlot, UnitStats } from './civTypes';
import type { Era, GameLength, Localized } from './eras';

/**
 * Базовые юниты: 5 боевых слотов × 6 эпох + разведчик и поселенец.
 * Уникальные юниты держав заменяют базовый своего слота и эпохи (docs/CIVS.md, раздел 3).
 */
export type UnitCategory = 'civilian' | 'military';

export interface UnitDef extends UnitStats {
  id: string;
  name: Localized;
  category: UnitCategory;
  /** Слот боевого юнита; у разведчика и поселенца нет */
  slot?: UnitSlot;
  era: Era;
  abilities: string[];
  /** Для интерфейса: max(атака, защита) */
  strength: number;
  /** Технология, открывающая юнит (заполняется деревом технологий) */
  tech?: string;
}

type Row = [
  id: string,
  ru: string,
  en: string,
  slot: UnitSlot | null,
  era: Era,
  attack: number,
  defense: number,
  moves: number,
  range: number,
  vision: number,
  cost: number,
  upkeep: number,
  abilities?: string[],
];

// prettier-ignore
const ROWS: Row[] = [
  ['settler', 'Поселенцы', 'Settlers', null, 1, 0, 0, 2, 0, 2, 60, 0],
  ['scout', 'Разведчик', 'Scout', null, 1, 3, 3, 3, 0, 3, 25, 0],
  // Эпоха I
  ['militia', 'Ополчение', 'Militia', 'infantry', 1, 6, 6, 2, 0, 2, 30, 0],
  ['archer', 'Лучник', 'Archer', 'ranged', 1, 6, 4, 2, 2, 2, 35, 0],
  ['chariot', 'Колесница', 'Chariot', 'cavalry', 1, 8, 4, 3, 0, 2, 40, 1],
  ['ram', 'Таран', 'Battering Ram', 'siege', 1, 10, 2, 1, 0, 1, 40, 1, ['vsCity']],
  ['galley', 'Галера', 'Galley', 'naval', 1, 6, 6, 3, 0, 2, 40, 1],
  // Эпоха II
  ['swordsman', 'Мечник', 'Swordsman', 'infantry', 2, 11, 9, 2, 0, 2, 55, 1],
  ['compositeArcher', 'Лучник с составным луком', 'Composite Bowman', 'ranged', 2, 9, 6, 2, 2, 2, 55, 1],
  ['horseman', 'Всадник', 'Horseman', 'cavalry', 2, 12, 7, 3, 0, 2, 60, 1],
  ['catapult', 'Катапульта', 'Catapult', 'siege', 2, 15, 3, 1, 2, 1, 65, 1, ['vsCity']],
  ['trireme', 'Трирема', 'Trireme', 'naval', 2, 10, 9, 4, 0, 2, 60, 1],
  // Эпоха III
  ['manAtArms', 'Латник', 'Man-at-Arms', 'infantry', 3, 15, 13, 2, 0, 2, 75, 1],
  ['crossbowman', 'Арбалетчик', 'Crossbowman', 'ranged', 3, 14, 9, 2, 2, 2, 75, 1],
  ['heavyHorseman', 'Тяжёлый всадник', 'Heavy Horseman', 'cavalry', 3, 18, 11, 3, 0, 2, 85, 2],
  ['mangonel', 'Мангонель', 'Mangonel', 'siege', 3, 20, 4, 1, 2, 1, 80, 1, ['vsCity']],
  ['cog', 'Когг', 'Cog', 'naval', 3, 13, 13, 4, 0, 2, 75, 1],
  // Эпоха IV
  ['pikeman', 'Пикинёр', 'Pikeman', 'infantry', 4, 18, 20, 2, 0, 2, 90, 2, ['antiCavalry']],
  ['paviseCrossbowman', 'Павезьер', 'Pavise Crossbowman', 'ranged', 4, 19, 13, 2, 2, 2, 95, 2],
  ['knight', 'Рыцарь', 'Knight', 'cavalry', 4, 26, 15, 3, 0, 2, 110, 2],
  ['trebuchet', 'Требушет', 'Trebuchet', 'siege', 4, 28, 5, 1, 2, 1, 100, 2, ['vsCity']],
  ['carrack', 'Каракка', 'Carrack', 'naval', 4, 18, 18, 4, 0, 2, 100, 2],
  // Эпоха V
  ['musketeer', 'Мушкетёр', 'Musketeer', 'infantry', 5, 26, 24, 2, 0, 2, 120, 2],
  ['arquebusier', 'Аркебузир', 'Arquebusier', 'ranged', 5, 24, 16, 2, 2, 2, 120, 2],
  ['reiter', 'Рейтар', 'Reiter', 'cavalry', 5, 32, 18, 3, 0, 2, 135, 3],
  ['bombard', 'Бомбарда', 'Bombard', 'siege', 5, 40, 6, 1, 2, 1, 130, 2, ['vsCity']],
  ['galleon', 'Галеон', 'Galleon', 'naval', 5, 26, 24, 4, 1, 2, 130, 2],
  // Эпоха VI
  ['lineInfantry', 'Линейная пехота', 'Line Infantry', 'infantry', 6, 34, 32, 2, 0, 2, 150, 3],
  ['jaeger', 'Егерь', 'Jäger', 'ranged', 6, 32, 22, 2, 2, 3, 150, 3],
  ['cuirassier', 'Кирасир', 'Cuirassier', 'cavalry', 6, 42, 24, 3, 0, 2, 170, 3],
  ['fieldCannon', 'Полевая пушка', 'Field Cannon', 'siege', 6, 50, 8, 2, 2, 1, 160, 3, ['vsCity']],
  ['shipOfTheLine', 'Линейный корабль', 'Ship of the Line', 'naval', 6, 36, 34, 4, 1, 2, 170, 4],
];

export const UNITS: Record<string, UnitDef> = Object.fromEntries(
  ROWS.map(([id, ru, en, slot, era, attack, defense, moves, range, vision, cost, upkeep, abilities]) => [
    id,
    {
      id,
      name: { ru, en },
      category: slot || id === 'scout' ? 'military' : 'civilian',
      ...(slot ? { slot } : {}),
      era,
      attack,
      defense,
      hp: 100,
      moves,
      range,
      vision,
      cost,
      upkeep,
      abilities: abilities ?? [],
      strength: Math.max(attack, defense),
    } satisfies UnitDef,
  ]),
);

/** Базовый юнит слота в эпохе */
export function baseUnit(slot: UnitSlot, era: Era): UnitDef | undefined {
  return Object.values(UNITS).find((u) => u.slot === slot && u.era === era);
}

/** Стартовый набор юнитов каждого игрока. */
export const START_UNITS: readonly string[] = ['settler', 'militia', 'scout'];

/** Стартовый набор по длине партии: в «Средневековье» эпохи I–II уже пройдены */
export function startUnitsFor(length: GameLength): readonly string[] {
  return length === 'medieval' ? ['settler', 'swordsman', 'scout'] : START_UNITS;
}
