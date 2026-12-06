import type { BuildingEffect } from './civTypes';
import type { Era, Localized } from './eras';

/**
 * Обычные здания: класс = id. Уникальное здание державы заменяет здание того же класса
 * и той же цены (docs/CIVS.md, раздел 3). Эффекты вступают в силу на этапе M2 (города).
 */
export interface BuildingDef {
  id: string;
  name: Localized;
  era: Era;
  cost: number;
  effects: BuildingEffect[];
  /** Технология, открывающая здание (заполняется деревом технологий) */
  tech?: string;
}

const b = (
  id: string,
  ru: string,
  en: string,
  era: Era,
  cost: number,
  effects: BuildingEffect[],
): BuildingDef => ({
  id,
  name: { ru, en },
  era,
  cost,
  effects,
});

export const BUILDINGS: Record<string, BuildingDef> = Object.fromEntries(
  [
    // Эпоха I
    b('granary', 'Амбар', 'Granary', 1, 40, [
      { k: 'flat', res: 'food', n: 2 },
      { k: 'cityPct', res: 'food', pct: 10 },
    ]),
    b('barracks', 'Казармы', 'Barracks', 1, 45, [{ k: 'xp', who: 'all', n: 15 }]),
    b('shrine', 'Святилище', 'Shrine', 1, 35, [
      { k: 'flat', res: 'culture', n: 1 },
      { k: 'stability', n: 1 },
    ]),
    b('palisade', 'Частокол', 'Palisade', 1, 40, [{ k: 'defense', n: 5 }]),
    b('monument', 'Памятник', 'Monument', 1, 35, [
      { k: 'flat', res: 'culture', n: 2 },
      { k: 'flat', res: 'influence', n: 1 },
    ]),
    b('workshop', 'Мастерская', 'Workshop', 1, 50, [{ k: 'flat', res: 'production', n: 2 }]),
    // Эпоха II
    b('library', 'Библиотека', 'Library', 2, 70, [{ k: 'flat', res: 'science', n: 3 }]),
    b('market', 'Рынок', 'Market', 2, 75, [
      { k: 'flat', res: 'gold', n: 3 },
      { k: 'cityPct', res: 'gold', pct: 10 },
    ]),
    b('walls', 'Каменные стены', 'Stone Walls', 2, 80, [{ k: 'defense', n: 10 }]),
    b('aqueduct', 'Акведук', 'Aqueduct', 2, 80, [
      { k: 'flat', res: 'food', n: 2 },
      { k: 'stability', n: 1 },
    ]),
    b('amphitheater', 'Амфитеатр', 'Amphitheater', 2, 75, [
      { k: 'flat', res: 'culture', n: 2 },
      { k: 'stability', n: 2 },
    ]),
    b('harbor', 'Гавань', 'Harbor', 2, 80, [
      { k: 'flat', res: 'food', n: 2 },
      { k: 'flat', res: 'gold', n: 1 },
    ]),
    b('stable', 'Конюшни', 'Stables', 2, 70, [
      { k: 'xp', who: 'cavalry', n: 20 },
      { k: 'train', who: 'cavalry', pct: 15 },
    ]),
    // Эпоха III
    b('monastery', 'Монастырь', 'Monastery', 3, 100, [
      { k: 'flat', res: 'science', n: 2 },
      { k: 'flat', res: 'culture', n: 2 },
    ]),
    b('forge', 'Кузница', 'Forge', 3, 100, [
      { k: 'flat', res: 'production', n: 3 },
      { k: 'flat', res: 'iron', n: 1 },
    ]),
    b('mill', 'Мельница', 'Mill', 3, 90, [{ k: 'flat', res: 'food', n: 3 }]),
    b('court', 'Суд', 'Courthouse', 3, 110, [
      { k: 'stability', n: 2 },
      { k: 'flat', res: 'influence', n: 2 },
    ]),
    // Эпоха IV
    b('university', 'Университет', 'University', 4, 140, [
      { k: 'flat', res: 'science', n: 4 },
      { k: 'cityPct', res: 'science', pct: 10 },
    ]),
    b('castle', 'Замок', 'Castle', 4, 150, [
      { k: 'defense', n: 15 },
      { k: 'stability', n: 1 },
    ]),
    b('guildHall', 'Дом гильдий', 'Guild Hall', 4, 140, [
      { k: 'flat', res: 'production', n: 3 },
      { k: 'flat', res: 'gold', n: 2 },
    ]),
    b('cathedral', 'Собор', 'Cathedral', 4, 150, [
      { k: 'flat', res: 'culture', n: 3 },
      { k: 'stability', n: 2 },
    ]),
    // Эпоха V
    b('bank', 'Банк', 'Bank', 5, 180, [
      { k: 'flat', res: 'gold', n: 4 },
      { k: 'cityPct', res: 'gold', pct: 15 },
    ]),
    b('shipyard', 'Верфь', 'Shipyard', 5, 170, [
      { k: 'flat', res: 'production', n: 2 },
      { k: 'train', who: 'naval', pct: 25 },
      { k: 'xp', who: 'naval', n: 20 },
    ]),
    b('printingHouse', 'Типография', 'Printing House', 5, 170, [
      { k: 'flat', res: 'science', n: 3 },
      { k: 'flat', res: 'culture', n: 2 },
    ]),
    b('starFort', 'Бастионная крепость', 'Star Fort', 5, 190, [{ k: 'defense', n: 20 }]),
    // Эпоха VI
    b('academy', 'Академия наук', 'Academy of Sciences', 6, 220, [{ k: 'flat', res: 'science', n: 6 }]),
    b('manufactory', 'Мануфактура', 'Manufactory', 6, 230, [{ k: 'flat', res: 'production', n: 5 }]),
    b('exchange', 'Биржа', 'Exchange', 6, 220, [
      { k: 'flat', res: 'gold', n: 5 },
      { k: 'tradeRoutes', n: 1 },
    ]),
    b('militaryAcademy', 'Военное училище', 'Military Academy', 6, 210, [
      { k: 'xp', who: 'all', n: 25 },
      { k: 'train', who: 'all', pct: 10 },
    ]),
    b('theater', 'Театр', 'Theatre', 6, 200, [
      { k: 'flat', res: 'culture', n: 4 },
      { k: 'stability', n: 2 },
    ]),
  ].map((x) => [x.id, x]),
);
