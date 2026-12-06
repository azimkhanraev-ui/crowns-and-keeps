/** Эпохи и длина партии (docs/CIVS.md, раздел 2). */
export type Era = 1 | 2 | 3 | 4 | 5 | 6;
export const ERAS: readonly Era[] = [1, 2, 3, 4, 5, 6];
export const ERA_ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'] as const;

export interface Localized {
  ru: string;
  en: string;
}

export const ERA_NAMES: Record<Era, Localized> = {
  1: { ru: 'Древний мир', en: 'Ancient World' },
  2: { ru: 'Античность', en: 'Classical Antiquity' },
  3: { ru: 'Раннее Средневековье', en: 'Early Middle Ages' },
  4: { ru: 'Высокое Средневековье', en: 'High Middle Ages' },
  5: { ru: 'Эпоха пороха', en: 'Age of Gunpowder' },
  6: { ru: 'Эпоха Просвещения', en: 'Age of Enlightenment' },
};

export type GameLength = 'medieval' | 'antiquity' | 'world';
export const GAME_LENGTHS: Record<GameLength, { from: Era; to: Era; name: Localized }> = {
  medieval: { from: 3, to: 5, name: { ru: 'Средневековье', en: 'Middle Ages' } },
  antiquity: { from: 1, to: 4, name: { ru: 'Античность и Средневековье', en: 'Antiquity and Middle Ages' } },
  world: { from: 1, to: 6, name: { ru: 'Всемирная история', en: 'World History' } },
};
export const GAME_LENGTH_IDS = Object.keys(GAME_LENGTHS) as GameLength[];

/** Эпохи диапазона [from, to] включительно. */
export function erasIn(from: Era, to: Era): Era[] {
  return ERAS.filter((e) => e >= from && e <= to);
}
