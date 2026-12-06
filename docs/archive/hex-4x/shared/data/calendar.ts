import type { GameLength } from './eras';

/**
 * Календарь. Ход — сезон (весна, лето, осень, зима), четыре хода — «год» партии.
 * Сколько лет проходит за такой год, зависит от длины партии и стадии: в древности
 * время летит быстрее, к эпохе Просвещения — медленнее (docs/CIVS.md, решение V10).
 */
export const TURNS_PER_YEAR = 4;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

interface Schedule {
  start: number;
  /** [сколько циклов по 4 хода, лет за цикл]; последний сегмент длится до конца */
  segments: [cycles: number, years: number][];
}

export const CALENDARS: Record<GameLength, Schedule> = {
  world: {
    start: -3000,
    segments: [
      [20, 100],
      [20, 60],
      [20, 25],
      [20, 20],
      [20, 15],
      [20, 10],
      [Infinity, 5],
    ],
  },
  antiquity: {
    start: -3000,
    segments: [
      [20, 100],
      [20, 60],
      [20, 25],
      [20, 15],
      [Infinity, 10],
    ],
  },
  medieval: {
    start: 500,
    segments: [
      [25, 20],
      [25, 16],
      [Infinity, 8],
    ],
  },
};

export function seasonOf(turn: number): Season {
  return SEASONS[turn % TURNS_PER_YEAR] as Season;
}

/** Год (отрицательный — до нашей эры). Года 0 нет: за 1 годом до н. э. идёт 1 год н. э. */
export function yearOf(turn: number, length: GameLength = 'medieval'): number {
  const cal = CALENDARS[length];
  let cycles = Math.floor(turn / TURNS_PER_YEAR);
  let year = cal.start;
  for (const [n, step] of cal.segments) {
    const k = Math.min(cycles, n);
    year += k * step;
    cycles -= k;
    if (cycles <= 0) break;
  }
  return year === 0 ? 1 : year;
}
