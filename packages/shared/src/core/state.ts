import type { RngState } from './rng';
import type {
  Difficulty,
  EventFrequency,
  MapSizeId,
  Personality,
  VictoryType,
  WorldType,
} from '../data/settings';

export type PlayerId = number;

export interface PlayerSetup {
  name: string;
  /** id королевства из data/kingdoms или 'random' */
  kingdomId: string;
  isHuman: boolean;
  difficulty: Difficulty;
  personality: Personality | 'random';
}

export interface GameSettings {
  seed: string;
  mapSize: MapSizeId;
  width: number;
  height: number;
  worldType: WorldType;
  /** 0..100 — доля моря */
  seaLevel: number;
  /** 0..100 — густота лесов */
  forests: number;
  /** 0..100 — гористость */
  mountains: number;
  players: PlayerSetup[];
  fogOfWar: boolean;
  /** 0 — без лимита */
  turnLimit: number;
  victories: Record<VictoryType, boolean>;
  eventFrequency: EventFrequency;
}

export interface Player {
  id: PlayerId;
  name: string;
  kingdomId: string;
  isHuman: boolean;
  difficulty: Difficulty;
  personality: Personality;
  color: number;
  alive: boolean;
  endedTurn: boolean;
}

export interface GameState {
  /** Версия формата сохранения */
  version: number;
  settings: GameSettings;
  turn: number;
  rng: RngState;
  players: Player[];
  nextId: number;
}

export const STATE_VERSION = 1;
