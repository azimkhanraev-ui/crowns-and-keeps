import { signal } from '@preact/signals';
import {
  ONLINE_LIMITS,
  PROTOCOL_VERSION,
  type ClientMessage,
  type Command,
  type RoomInfo,
  type RoomOptions,
  type ServerMessage,
} from '@ck/shared';
import { getServerUrl } from '../config';
import { applyRemoteState, showToast } from './store';

/**
 * Сетевая игра: одно WebSocket-соединение с сервером. Партия живёт на сервере,
 * сюда приходят комната (лобби) и вид карты этого игрока.
 * При обрыве — переподключение с тем же токеном: сервер вернёт в комнату.
 */
export type NetStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'failed';

export const netStatus = signal<NetStatus>('idle');
export const room = signal<RoomInfo | null>(null);
/** Сетевая партия идёт (игровой экран работает через сервер) */
export const onlineGame = signal(false);

const TOKEN_KEY = 'ck.netToken';
const NICK_KEY = 'ck.nick';

function token(): string {
  let tk = localStorage.getItem(TOKEN_KEY);
  if (!tk || !/^[A-Za-z0-9_-]{16,64}$/.test(tk)) {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    tk = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    localStorage.setItem(TOKEN_KEY, tk);
  }
  return tk;
}

export function savedNick(): string {
  return localStorage.getItem(NICK_KEY) ?? '';
}

let ws: WebSocket | null = null;
let wanted = false;
let retries = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let pingTimer: ReturnType<typeof setInterval> | undefined;
let nick = '';
/** Что сделать сразу после подключения (создать комнату / войти) */
let afterWelcome: ClientMessage | null = null;

function send(m: ClientMessage): boolean {
  if (ws?.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(m));
  return true;
}

function onMessage(m: ServerMessage): void {
  switch (m.t) {
    case 'welcome':
      netStatus.value = 'online';
      retries = 0;
      if (afterWelcome) send(afterWelcome);
      afterWelcome = null;
      break;
    case 'room':
      room.value = m.room;
      break;
    case 'left':
      room.value = null;
      onlineGame.value = false;
      break;
    case 'state':
      onlineGame.value = true;
      applyRemoteState(m.view, m.events);
      break;
    case 'error':
      showToast(m.code);
      if (m.code === 'net.protocolMismatch') {
        wanted = false;
        netStatus.value = 'failed';
      }
      break;
    case 'pong':
      break;
  }
}

function open(): void {
  clearTimeout(retryTimer);
  let url: string;
  try {
    url = getServerUrl();
    ws = new WebSocket(url);
  } catch {
    netStatus.value = 'failed';
    return;
  }
  const sock = ws;
  sock.onopen = () => {
    sock.send(JSON.stringify({ t: 'hello', protocol: PROTOCOL_VERSION, nick, token: token() }));
    clearInterval(pingTimer);
    pingTimer = setInterval(() => send({ t: 'ping', n: Date.now() % 1e9 }), 25000);
  };
  sock.onmessage = (e) => {
    try {
      onMessage(JSON.parse(String(e.data)) as ServerMessage);
    } catch {
      /* битое сообщение пропускаем */
    }
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    clearInterval(pingTimer);
    ws = null;
    if (!wanted) {
      netStatus.value = 'idle';
      return;
    }
    // Ещё ни разу не подключились — сервер недоступен; иначе пробуем вернуться
    if (netStatus.value === 'connecting' || retries >= 8) {
      netStatus.value = 'failed';
      return;
    }
    netStatus.value = 'reconnecting';
    retries++;
    retryTimer = setTimeout(open, Math.min(1000 * 2 ** retries, 15000));
  };
}

const cleanNick = (s: string) => s.trim().slice(0, ONLINE_LIMITS.nickMax) || 'Игрок';

/** Подключиться (если ещё нет) и выполнить действие. */
function connectAnd(msg: ClientMessage | null, playerNick: string): void {
  nick = cleanNick(playerNick);
  localStorage.setItem(NICK_KEY, nick);
  wanted = true;
  if (ws && netStatus.value === 'online') {
    if (msg) send(msg);
    return;
  }
  afterWelcome = msg;
  netStatus.value = 'connecting';
  retries = 0;
  ws?.close();
  open();
}

export function connect(playerNick: string): void {
  connectAnd(null, playerNick);
}

export function createRoom(playerNick: string, options: RoomOptions): void {
  connectAnd({ t: 'create', options, nick: cleanNick(playerNick) }, playerNick);
}

export function joinRoom(playerNick: string, code: string): void {
  connectAnd({ t: 'join', code, nick: cleanNick(playerNick) }, playerNick);
}

export function startRoom(): void {
  send({ t: 'start' });
}

export function sendNetCommand(cmd: Command): boolean {
  if (!send({ t: 'cmd', cmd })) {
    showToast('net.offline');
    return false;
  }
  return true;
}

/** Выйти из комнаты и закрыть соединение. */
export function leaveOnline(): void {
  send({ t: 'leave' });
  wanted = false;
  clearTimeout(retryTimer);
  clearInterval(pingTimer);
  const sock = ws;
  ws = null;
  // даём «leave» уйти до закрытия
  setTimeout(() => sock?.close(), 100);
  room.value = null;
  onlineGame.value = false;
  netStatus.value = 'idle';
}
