/** Календарь: 1 год = 4 хода. */
export const START_YEAR = 1000;
export const TURNS_PER_YEAR = 4;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

export function seasonOf(turn: number): Season {
  return SEASONS[turn % TURNS_PER_YEAR] as Season;
}

export function yearOf(turn: number): number {
  return START_YEAR + Math.floor(turn / TURNS_PER_YEAR);
}
