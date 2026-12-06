/**
 * Протокол lockstep (каркас; полностью — этап M11). Сервер не считает игру: он раздаёт места в
 * комнате и ретранслирует команды игроков с номером тика. Все клиенты применяют одни и те же
 * команды в одном и том же тике и сверяют хэш состояния.
 */
export const LOCKSTEP_PROTOCOL = 1;

export type LockstepClientMessage =
  | { t: 'hello'; protocol: number; nick: string }
  | { t: 'create' }
  | { t: 'join'; code: string }
  | { t: 'cmd'; tick: number; data: unknown }
  | { t: 'hash'; tick: number; hash: string };

export type LockstepServerMessage =
  | { t: 'welcome'; protocol: number }
  | { t: 'room'; code: string; seat: number; seats: string[] }
  | { t: 'cmd'; seat: number; tick: number; data: unknown }
  | { t: 'desync'; tick: number }
  | { t: 'error'; key: string };

/** Код комнаты: 5 символов без похожих (0/O, 1/I) */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function isLockstepClientMessage(v: unknown): v is LockstepClientMessage {
  if (!v || typeof v !== 'object') return false;
  const m = v as Record<string, unknown>;
  switch (m.t) {
    case 'hello':
      return typeof m.protocol === 'number' && typeof m.nick === 'string' && m.nick.length <= 32;
    case 'create':
      return true;
    case 'join':
      return typeof m.code === 'string' && m.code.length <= 8;
    case 'cmd':
      return Number.isInteger(m.tick) && (m.tick as number) >= 0;
    case 'hash':
      return Number.isInteger(m.tick) && typeof m.hash === 'string' && m.hash.length <= 32;
    default:
      return false;
  }
}
