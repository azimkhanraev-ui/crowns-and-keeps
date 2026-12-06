import type { Effect } from './civTypes';
import type { Era, Localized } from './eras';

/**
 * Чудеса света: 3–4 на эпоху, по одному на всю партию (кто первый построит).
 * Эффекты — те же, что у держав (каталог budget.ts), поэтому ценность чудес одной эпохи
 * сравнима и проверяется тестом.
 */
export interface WonderDef {
  id: string;
  name: Localized;
  era: Era;
  cost: number;
  text: Localized;
  effects: Effect[];
}

/** Цена чуда по эпохам */
export const WONDER_COST: Record<Era, number> = { 1: 180, 2: 320, 3: 500, 4: 700, 5: 950, 6: 1250 };

const w = (id: string, ru: string, en: string, era: Era, text: Localized, effects: Effect[]): WonderDef => ({
  id,
  name: { ru, en },
  era,
  cost: WONDER_COST[era],
  text,
  effects,
});

export const WONDERS: readonly WonderDef[] = [
  w('pyramids', 'Пирамиды', 'Pyramids', 1, { ru: '+15% производства.', en: '+15% production.' }, [
    { k: 'yield', res: 'production', pct: 15 },
  ]),
  w('stonehenge', 'Стоунхендж', 'Stonehenge', 1, { ru: '+30% культуры.', en: '+30% culture.' }, [
    { k: 'yield', res: 'culture', pct: 30 },
  ]),
  w('greatZiggurat', 'Великий зиккурат', 'Great Ziggurat', 1, { ru: '+20% науки.', en: '+20% science.' }, [
    { k: 'yield', res: 'science', pct: 20 },
  ]),
  w(
    'lighthouse',
    'Фаросский маяк',
    'Lighthouse of Alexandria',
    2,
    { ru: 'Корабли ходят на 1 клетку дальше, +10% золота.', en: 'Ships move 1 tile further; +10% gold.' },
    [
      { k: 'moves', who: 'naval', add: 1 },
      { k: 'yield', res: 'gold', pct: 10 },
    ],
  ),
  w(
    'greatLibrary',
    'Александрийская библиотека',
    'Library of Alexandria',
    2,
    { ru: '+20% науки.', en: '+20% science.' },
    [{ k: 'yield', res: 'science', pct: 20 }],
  ),
  w(
    'greatWall',
    'Великая стена',
    'Great Wall',
    2,
    { ru: 'Стены вдвое дешевле, защита +8%.', en: 'Walls cost half; +8% defence.' },
    [
      { k: 'cost', what: 'walls', pct: -50 },
      { k: 'combat', vs: 'all', pct: 8, mode: 'defense' },
    ],
  ),
  w('colossus', 'Колосс Родосский', 'Colossus of Rhodes', 2, { ru: '+25% золота.', en: '+25% gold.' }, [
    { k: 'yield', res: 'gold', pct: 25 },
  ]),
  w(
    'hagiaSophia',
    'Святая София',
    'Hagia Sophia',
    3,
    { ru: 'Стабильность городов +2, +5% культуры.', en: '+2 city stability; +5% culture.' },
    [
      { k: 'stability', add: 2 },
      { k: 'yield', res: 'culture', pct: 5 },
    ],
  ),
  w('borobudur', 'Боробудур', 'Borobudur', 3, { ru: '+30% культуры.', en: '+30% culture.' }, [
    { k: 'yield', res: 'culture', pct: 30 },
  ]),
  w('grandCanal', 'Великий канал', 'Grand Canal', 3, { ru: '+15% еды.', en: '+15% food.' }, [
    { k: 'yield', res: 'food', pct: 15 },
  ]),
  w(
    'notreDame',
    'Собор Парижской Богоматери',
    'Notre-Dame de Paris',
    4,
    { ru: 'Стабильность +1, +15% культуры.', en: '+1 stability; +15% culture.' },
    [
      { k: 'stability', add: 1 },
      { k: 'yield', res: 'culture', pct: 15 },
    ],
  ),
  w('angkorWat', 'Ангкор-Ват', 'Angkor Wat', 4, { ru: '+15% науки.', en: '+15% science.' }, [
    { k: 'yield', res: 'science', pct: 15 },
  ]),
  w(
    'alhambra',
    'Альгамбра',
    'Alhambra',
    4,
    { ru: 'Защита +12%, +5% культуры.', en: '+12% defence; +5% culture.' },
    [
      { k: 'combat', vs: 'all', pct: 12, mode: 'defense' },
      { k: 'yield', res: 'culture', pct: 5 },
    ],
  ),
  w(
    'forbiddenCity',
    'Запретный город',
    'Forbidden City',
    5,
    { ru: 'Управление на 30% дешевле.', en: 'Administration costs 30% less.' },
    [{ k: 'cost', what: 'admin', pct: -30 }],
  ),
  w('tajMahal', 'Тадж-Махал', 'Taj Mahal', 5, { ru: '+25% культуры.', en: '+25% culture.' }, [
    { k: 'yield', res: 'culture', pct: 25 },
  ]),
  w(
    'stPetersBasilica',
    'Собор Святого Петра',
    "St Peter's Basilica",
    5,
    { ru: 'Стабильность городов +2.', en: '+2 city stability.' },
    [{ k: 'stability', add: 2 }],
  ),
  w('versailles', 'Версаль', 'Versailles', 6, { ru: '+25% влияния.', en: '+25% influence.' }, [
    { k: 'yield', res: 'influence', pct: 25 },
  ]),
  w('encyclopedie', 'Энциклопедия', 'Encyclopédie', 6, { ru: '+15% науки.', en: '+15% science.' }, [
    { k: 'yield', res: 'science', pct: 15 },
  ]),
  w(
    'greenwichObservatory',
    'Гринвичская обсерватория',
    'Greenwich Observatory',
    6,
    {
      ru: 'Корабли ходят на 1 клетку дальше, флот на 10% сильнее.',
      en: 'Ships move 1 tile further; the fleet is 10% stronger.',
    },
    [
      { k: 'moves', who: 'naval', add: 1 },
      { k: 'combat', vs: 'naval', pct: 10 },
    ],
  ),
];
