/** Протокол клиент ↔ сервер (JSON по WebSocket). */
import type { Command, GameEvent } from '../rules/commands';
import type { PlayerView } from '../rules/view';
import type { MapSizeId, WorldType } from '../data/settings';
import { isPickRules, type PickRules, type PickView } from './draft';

/** 3 — выбор держав в лобби: длина партии, режим выбора, баны, драфт */
export const PROTOCOL_VERSION = 3;

/** Сетевой размер карты: без «огромной» и «своей» — сервер считает партии всех комнат. */
export const ONLINE_MAP_SIZES = ['tiny', 'small', 'medium', 'large'] as const;
export type OnlineMapSize = (typeof ONLINE_MAP_SIZES)[number] & MapSizeId;
export const ONLINE_LIMITS = { maxHumans: 8, maxBots: 6, codeLength: 5, nickMax: 24 } as const;

/** Параметры комнаты, которые выбирает хост (включая правила выбора держав). */
export interface RoomOptions extends PickRules {
  mapSize: OnlineMapSize;
  worldType: Exclude<WorldType, 'random'> | 'random';
  bots: number;
  fogOfWar: boolean;
}

export interface SeatInfo {
  nick: string;
  online: boolean;
  host: boolean;
  /** Номер игрока в партии (после старта) */
  playerId?: number;
  /** Хост включил этому игроку гандикап новичка */
  beginner: boolean;
}

export interface RoomInfo {
  code: string;
  you: number;
  seats: SeatInfo[];
  options: RoomOptions;
  started: boolean;
  /** Состояние выбора держав (то, что видно этому игроку) */
  picks: PickView;
  /** Отпечаток данных держав у хозяина партии: если не совпадает со своим — данные правили вручную */
  dataHash: string;
}

export type ClientMessage =
  | { t: 'hello'; protocol: number; nick: string; token: string }
  | { t: 'ping'; n: number }
  | { t: 'create'; options: RoomOptions; nick?: string }
  | { t: 'join'; code: string; nick?: string }
  | { t: 'leave' }
  | { t: 'start' }
  | { t: 'ban'; civId: string }
  | { t: 'pick'; civId: string; leaderId: string }
  | { t: 'beginner'; seat: number; on: boolean }
  | { t: 'cmd'; cmd: Command };

export type ServerMessage =
  | { t: 'welcome'; protocol: number; serverVersion: string }
  | { t: 'pong'; n: number }
  | { t: 'error'; code: string }
  | { t: 'room'; room: RoomInfo }
  | { t: 'left' }
  | { t: 'state'; view: PlayerView; events: GameEvent[] };

const CLIENT_TYPES = new Set([
  'hello',
  'ping',
  'create',
  'join',
  'leave',
  'start',
  'cmd',
  'ban',
  'pick',
  'beginner',
]);

/** Только форма сообщения; содержимое проверяет обработчик (сообщение пришло из сети). */
export function isClientMessage(v: unknown): v is ClientMessage {
  if (typeof v !== 'object' || v === null) return false;
  const t = (v as { t?: unknown }).t;
  return typeof t === 'string' && CLIENT_TYPES.has(t);
}

export function isRoomOptions(v: unknown): v is RoomOptions {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.mapSize === 'string' &&
    (ONLINE_MAP_SIZES as readonly string[]).includes(o.mapSize) &&
    typeof o.worldType === 'string' &&
    ['continents', 'archipelago', 'plains', 'highlands', 'random'].includes(o.worldType) &&
    typeof o.bots === 'number' &&
    Number.isInteger(o.bots) &&
    o.bots >= 0 &&
    o.bots <= ONLINE_LIMITS.maxBots &&
    typeof o.fogOfWar === 'boolean' &&
    isPickRules(o)
  );
}

/** Код комнаты: заглавные латинские буквы без похожих (I, O). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function normalizeRoomCode(s: string): string {
  return s
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, ONLINE_LIMITS.codeLength);
}
