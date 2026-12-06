/** Базовые юниты (расширяется на этапе M3). */
export type UnitCategory = 'civilian' | 'military';

export interface UnitDef {
  id: string;
  category: UnitCategory;
  moves: number;
  vision: number;
  strength: number;
  hp: number;
}

export const UNITS: Record<string, UnitDef> = {
  settler: { id: 'settler', category: 'civilian', moves: 2, vision: 2, strength: 0, hp: 100 },
  scout: { id: 'scout', category: 'military', moves: 3, vision: 3, strength: 3, hp: 100 },
  militia: { id: 'militia', category: 'military', moves: 2, vision: 2, strength: 6, hp: 100 },
};

/** Стартовый набор юнитов каждого игрока. */
export const START_UNITS: readonly string[] = ['settler', 'militia', 'scout'];
