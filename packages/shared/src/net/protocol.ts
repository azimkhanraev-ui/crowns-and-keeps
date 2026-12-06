/** Протокол клиент ↔ сервер (JSON по WebSocket). */
export const PROTOCOL_VERSION = 1;

export type ClientMessage =
  { t: 'hello'; protocol: number; nick: string; token: string } | { t: 'ping'; n: number };

export type ServerMessage =
  | { t: 'welcome'; protocol: number; serverVersion: string }
  | { t: 'pong'; n: number }
  | { t: 'error'; code: string };

export function isClientMessage(v: unknown): v is ClientMessage {
  if (typeof v !== 'object' || v === null) return false;
  const t = (v as { t?: unknown }).t;
  return t === 'hello' || t === 'ping';
}
