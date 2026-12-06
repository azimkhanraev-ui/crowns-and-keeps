import type { GameLength } from '../data/eras';
import { MAP_SIZES, type MapSizeId, type MapType } from '../world/terrain';

export const DIFFICULTIES = ['peasant', 'knight', 'king'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const PERSONALITIES = [
  'random',
  'conqueror',
  'builder',
  'scholar',
  'merchant',
  'diplomat',
  'besieger',
] as const;
export type Personality = (typeof PERSONALITIES)[number];
/** Что происходит, когда король погибает (раздел 7) */
export const KING_DEATH = ['defeat', 'wounded', 'respawn'] as const;
export type KingDeath = (typeof KING_DEATH)[number];
export const START_CASTLES = ['none', 'small', 'medium'] as const;
export type StartCastle = (typeof START_CASTLES)[number];
export const START_RESOURCES = ['low', 'normal', 'high'] as const;
export type StartResources = (typeof START_RESOURCES)[number];

export interface PlayerSlot {
  name: string;
  isHuman: boolean;
  civId: string;
  leaderId: string;
  /** Индекс цвета в палитре игроков */
  color: number;
  /** Команда: игроки одной команды — союзники (0 — каждый сам за себя) */
  team: number;
  difficulty: Difficulty;
  personality: Personality;
}

export interface MatchSettings {
  seed: string;
  mapSize: MapSizeId;
  mapType: MapType;
  players: PlayerSlot[];
  /** Диапазон эпох партии (по умолчанию Средневековье, III–V) */
  eras: GameLength;
  startResources: StartResources;
  startCastle: StartCastle;
  kingDeath: KingDeath;
  /** Секунд «мирного времени» в начале */
  peaceSeconds: number;
  /** Множитель скорости игры: 1 — 20 тиков в секунду */
  speed: number;
  fog: boolean;
  weather: boolean;
  events: boolean;
  victory: { lord: boolean; domination: boolean; gold: boolean; time: boolean };
}

/** Сколько ботов можно на карте этого размера (1–7, на огромной до 11) */
export function maxBots(size: MapSizeId): number {
  return MAP_SIZES[size].maxPlayers - 1;
}

export function defaultMatch(seed: string): MatchSettings {
  return {
    seed,
    mapSize: 'small',
    mapType: 'plains',
    players: [
      {
        name: 'Игрок',
        isHuman: true,
        civId: 'random',
        leaderId: 'random',
        color: 0,
        team: 0,
        difficulty: 'knight',
        personality: 'random',
      },
      {
        name: 'Бот',
        isHuman: false,
        civId: 'random',
        leaderId: 'random',
        color: 1,
        team: 0,
        difficulty: 'knight',
        personality: 'random',
      },
    ],
    eras: 'medieval',
    startResources: 'normal',
    startCastle: 'none',
    kingDeath: 'wounded',
    peaceSeconds: 0,
    speed: 1,
    fog: false,
    weather: true,
    events: true,
    victory: { lord: true, domination: false, gold: false, time: false },
  };
}
