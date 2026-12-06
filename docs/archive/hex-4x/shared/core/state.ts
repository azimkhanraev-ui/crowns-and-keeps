import type { Effect } from '../data/civTypes';
import type { RngState } from './rng';
import type {
  Difficulty,
  EventFrequency,
  MapSizeId,
  Personality,
  VictoryType,
  WorldType,
} from '../data/settings';
import type { GameLength } from '../data/eras';

export type PlayerId = number;

export interface PlayerSetup {
  name: string;
  /** id державы из data/civs или 'random' */
  civId: string;
  /** id правителя этой державы или 'random' */
  leaderId: string;
  isHuman: boolean;
  difficulty: Difficulty;
  personality: Personality | 'random';
  /** Гандикап новичка: небольшой бонус ресурсов (по решению хоста) */
  handicap?: boolean;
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
  /** Длина партии: диапазон эпох */
  gameLength: GameLength;
  fogOfWar: boolean;
  /** 0 — без лимита */
  turnLimit: number;
  victories: Record<VictoryType, boolean>;
  eventFrequency: EventFrequency;
}

export interface Player {
  id: PlayerId;
  name: string;
  civId: string;
  leaderId: string;
  isHuman: boolean;
  difficulty: Difficulty;
  personality: Personality;
  /** Гандикап новичка (см. PlayerSetup.handicap) */
  handicap: boolean;
  color: number;
  alive: boolean;
  endedTurn: boolean;
  /** Стартовый тайл */
  startTile: number;
  /** Исследованные тайлы — упакованный битсет в base64 */
  explored: string;
  /** Изученные технологии (data/techs) */
  techs: string[];
  /** Событие державы, ждущее решения игрока (id из данных державы) */
  pendingEvent: string | null;
  /** Ход последнего события (события не чаще раза в EVENT_GAP ходов) */
  lastEventTurn: number;
  /** Временные эффекты (события, позже — указы) */
  modifiers: Modifier[];
  /** Выравнивающий коэффициент длины партии для бонусов пары (CIVS.md, V17) */
  balance: number;
}

export interface Modifier {
  source: string;
  effects: Effect[];
  /** Действует, пока номер хода меньше until */
  until: number;
}

export interface GameState {
  /** Версия формата сохранения */
  version: number;
  settings: GameSettings;
  turn: number;
  rng: RngState;
  players: Player[];
  map: MapData;
  units: Unit[];
  nextId: number;
}

/** 2 — державы и правители вместо королевств (миграция в core/migrate.ts) */
/** 3 — события держав и временные модификаторы */
export const STATE_VERSION = 3;

/** Статичная карта (после генерации не меняется). Плоские массивы, индекс = y * width + x. */
export interface MapData {
  width: number;
  height: number;
  /** TerrainId или UNKNOWN в маскированном виде */
  terrain: number[];
  relief: number[];
  feature: number[];
  /** 0 — нет реки; иначе 1 + направление стока (0..5) */
  river: number[];
  /** индекс в RESOURCES или NO_RESOURCE */
  resource: number[];
  /** высота 0..255 */
  elevation: number[];
  /** номер массива суши/воды (для ИИ и проверки стартов) */
  region: number[];
}

export interface Unit {
  id: number;
  owner: PlayerId;
  type: string;
  tile: number;
  moves: number;
  hp: number;
}
