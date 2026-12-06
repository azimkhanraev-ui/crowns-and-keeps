import { signal } from '@preact/signals';
import Peer, { type DataConnection } from 'peerjs';
import {
  GameHost,
  ONLINE_LIMITS,
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  type ClientMessage,
  type Command,
  type RoomInfo,
  type RoomOptions,
  type ServerMessage,
} from '@ck/shared';
import { APP_VERSION, getServerUrl } from '../config';
import { applyRemoteState, showToast } from './store';

/**
 * Сетевая игра. По умолчанию — напрямую между игроками (WebRTC):
 * игра того, кто создал комнату (хоста), сама ведёт партию, гости подключаются к ней по коду комнаты.
 * Сервер PeerJS только помогает найти друг друга по коду; ходы идут напрямую (или через TURN-ретранслятор,
 * если прямое соединение невозможно). Если в настройках задан адрес выделенного сервера — играем через него.
 */
export type NetStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'failed';
export type NetRole = 'host' | 'guest' | 'server';

export const netStatus = signal<NetStatus>('idle');
export const netRole = signal<NetRole | null>(null);
export const room = signal<RoomInfo | null>(null);
/** Сетевая партия идёт (игровой экран работает через сеть) */
export const onlineGame = signal(false);
/** Причина последней неудачи (i18n-ключ) */
export const netError = signal<string | null>(null);

const TOKEN_KEY = 'ck.netToken';
const NICK_KEY = 'ck.nick';
/** Адрес хоста в PeerJS: префикс + код комнаты */
// Режим binary: PeerJS сам режет большие сообщения (вид карты — до ~100 КБ; у json предел 16 КБ)
const PEER_PREFIX = 'crowns-and-keeps-v2-';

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

const cleanNick = (s: string) => s.trim().slice(0, ONLINE_LIMITS.nickMax) || 'Игрок';

function randomInt(n: number): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! % n;
}

function randomCode(): string {
  let c = '';
  for (let i = 0; i < ONLINE_LIMITS.codeLength; i++)
    c += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  return c;
}

// ---------------------------------------------------------------- приём сообщений

function onMessage(m: ServerMessage): void {
  switch (m.t) {
    case 'welcome':
      netStatus.value = 'online';
      netError.value = null;
      retries = 0;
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
      if (m.code === 'net.protocolMismatch') fail('net.protocolMismatch');
      break;
    case 'pong':
      break;
  }
}

// ---------------------------------------------------------------- транспорт

/** Текущее соединение с хозяином партии (своим, удалённым хостом или сервером). */
interface Link {
  send(m: ClientMessage): void;
  close(): void;
}

let link: Link | null = null;
let peer: Peer | null = null;
let host: GameHost | null = null;
let wanted = false;
let retries = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let pingTimer: ReturnType<typeof setInterval> | undefined;
let nick = '';
/** Код комнаты, к которой подключён гость (для переподключения) */
let guestCode = '';

function hello(): ClientMessage {
  return { t: 'hello', protocol: PROTOCOL_VERSION, nick, token: token() };
}

function fail(reason: string): void {
  netError.value = reason;
  netStatus.value = 'failed';
  wanted = false;
  teardown();
}

function teardown(): void {
  clearTimeout(retryTimer);
  clearInterval(pingTimer);
  const l = link;
  link = null;
  l?.close();
  const p = peer;
  peer = null;
  host = null;
  // даём последним сообщениям уйти
  setTimeout(() => p?.destroy(), 150);
}

function startPing(): void {
  clearInterval(pingTimer);
  pingTimer = setInterval(() => link?.send({ t: 'ping', n: Date.now() % 1e9 }), 20000);
}

/** Режим: выделенный сервер, если его адрес задан в настройках. */
function serverUrl(): string {
  return getServerUrl().trim();
}

// --- выделенный сервер (WebSocket)

function openServer(after: ClientMessage | null): void {
  let ws: WebSocket;
  try {
    ws = new WebSocket(serverUrl());
  } catch {
    fail('net.serverUnreachable');
    return;
  }
  const l: Link = {
    send: (m) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m)),
    close: () => ws.close(),
  };
  link = l;
  ws.onopen = () => {
    l.send(hello());
    if (after) l.send(after);
    startPing();
  };
  ws.onmessage = (e) => {
    try {
      onMessage(JSON.parse(String(e.data)) as ServerMessage);
    } catch {
      /* битое сообщение пропускаем */
    }
  };
  ws.onclose = () => {
    if (link !== l) return;
    link = null;
    lostConnection(() => openServer(null), 'net.serverUnreachable');
  };
}

// --- P2P: хост

const peerOptions = { debug: 0 } as const;

function startHost(options: RoomOptions, attempt = 0): void {
  const code = randomCode();
  const p = new Peer(PEER_PREFIX + code, peerOptions);
  peer = p;
  p.on('open', () => {
    const h = new GameHost(
      { randomInt, randomSeed: () => `${Date.now().toString(36)}-${randomCode()}`, now: () => Date.now() },
      { version: APP_VERSION, fixedRoom: code },
    );
    host = h;
    // Собственный игрок хоста — без сети, сообщения передаются напрямую
    const own = h.open(
      (m) => queueMicrotask(() => onMessage(m)),
      () => undefined,
      true,
    );
    link = { send: (m) => own.receive(JSON.stringify(m)), close: () => own.close() };
    link.send(hello());
    link.send({ t: 'create', options, nick });
  });
  p.on('connection', (conn: DataConnection) => {
    conn.on('open', () => {
      const h = host;
      if (!h) return conn.close();
      const session = h.open(
        (m) => {
          if (conn.open) void conn.send(JSON.stringify(m));
        },
        () => conn.close(),
      );
      conn.on('data', (d) => session.receive(typeof d === 'string' ? d : String(d)));
      conn.on('close', () => session.close());
      conn.on('error', () => session.close());
    });
  });
  p.on('disconnected', () => {
    // Связь с сервером поиска потеряна: открытые соединения с гостями живут, но новые не придут
    if (wanted && peer === p && !p.destroyed) setTimeout(() => !p.destroyed && p.reconnect(), 2000);
  });
  p.on('error', (err: { type?: string }) => {
    if (peer !== p) return;
    if (err.type === 'unavailable-id' && attempt < 5) {
      // Код занят другой комнатой — берём другой
      p.destroy();
      startHost(options, attempt + 1);
      return;
    }
    if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
      if (!host) fail('net.lobbyUnreachable');
      return;
    }
    if (err.type === 'browser-incompatible') fail('net.noWebrtc');
  });
}

// --- P2P: гость

function connectGuest(code: string, joinAfter: boolean): void {
  const reuse = !!peer && !peer.destroyed;
  const p = reuse ? peer! : new Peer(peerOptions);
  peer = p;
  if (!reuse) watchGuestPeer(p, code);
  const go = () => {
    const conn = p.connect(PEER_PREFIX + code, { reliable: true, serialization: 'binary' });
    const l: Link = {
      send: (m) => {
        if (conn.open) void conn.send(JSON.stringify(m));
      },
      close: () => conn.close(),
    };
    conn.on('open', () => {
      link = l;
      l.send(hello());
      if (joinAfter) l.send({ t: 'join', code, nick });
      startPing();
    });
    conn.on('data', (d) => {
      try {
        onMessage(JSON.parse(String(d)) as ServerMessage);
      } catch {
        /* пропускаем */
      }
    });
    conn.on('close', () => {
      if (link !== l) return;
      link = null;
      lostConnection(() => connectGuest(code, false), 'net.hostLeft');
    });
  };
  if (p.open) go();
  else p.once('open', go);
}

/** Ошибки поиска хоста — один обработчик на объект Peer. */
function watchGuestPeer(p: Peer, code: string): void {
  p.on('error', (err: { type?: string }) => {
    if (peer !== p) return;
    if (err.type === 'peer-unavailable') {
      // Хоста с таким кодом нет: при первом входе — неверный код, при переподключении — хост ушёл
      if (netStatus.value === 'reconnecting') retryLater(() => connectGuest(code, false), 'net.hostLeft');
      else fail('net.noRoom');
    } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
      if (netStatus.value === 'connecting') fail('net.lobbyUnreachable');
    } else if (err.type === 'browser-incompatible') fail('net.noWebrtc');
  });
}

function retryLater(again: () => void, giveUpReason: string): void {
  if (!wanted) return;
  if (retries >= 8) {
    fail(giveUpReason);
    return;
  }
  netStatus.value = 'reconnecting';
  retries++;
  clearTimeout(retryTimer);
  retryTimer = setTimeout(again, Math.min(1000 * 2 ** retries, 15000));
}

function lostConnection(again: () => void, giveUpReason: string): void {
  clearInterval(pingTimer);
  if (!wanted) {
    netStatus.value = 'idle';
    return;
  }
  // Ещё ни разу не подключились — сразу ошибка; иначе пробуем вернуться
  if (netStatus.value === 'connecting') {
    fail(giveUpReason);
    return;
  }
  retryLater(again, giveUpReason);
}

// ---------------------------------------------------------------- действия экрана «Онлайн»

function begin(playerNick: string, role: NetRole): void {
  teardown();
  nick = cleanNick(playerNick);
  localStorage.setItem(NICK_KEY, nick);
  wanted = true;
  retries = 0;
  netError.value = null;
  netRole.value = role;
  netStatus.value = 'connecting';
}

/** Вернуться в комнату после перезапуска (только для выделенного сервера: P2P-хост держит партию в памяти). */
export function connect(playerNick: string): void {
  if (!serverUrl() || link) return;
  begin(playerNick, 'server');
  openServer(null);
}

export function createRoom(playerNick: string, options: RoomOptions): void {
  if (serverUrl()) {
    if (link && netRole.value === 'server' && netStatus.value === 'online') {
      nick = cleanNick(playerNick);
      link.send({ t: 'create', options, nick });
      return;
    }
    begin(playerNick, 'server');
    openServer({ t: 'create', options, nick });
    return;
  }
  begin(playerNick, 'host');
  startHost(options);
}

export function joinRoom(playerNick: string, code: string): void {
  if (serverUrl()) {
    if (link && netRole.value === 'server' && netStatus.value === 'online') {
      nick = cleanNick(playerNick);
      link.send({ t: 'join', code, nick });
      return;
    }
    begin(playerNick, 'server');
    openServer({ t: 'join', code, nick });
    return;
  }
  begin(playerNick, 'guest');
  guestCode = code;
  connectGuest(guestCode, true);
}

export function startRoom(): void {
  link?.send({ t: 'start' });
}

export function sendNetCommand(cmd: Command): boolean {
  if (!link) {
    showToast('net.offline');
    return false;
  }
  link.send({ t: 'cmd', cmd });
  return true;
}

/** Выйти из комнаты и закрыть соединение. Если вы хост — партия для всех заканчивается. */
export function leaveOnline(): void {
  link?.send({ t: 'leave' });
  wanted = false;
  teardown();
  room.value = null;
  onlineGame.value = false;
  netRole.value = null;
  netStatus.value = 'idle';
}

/** Выбор державы в лобби */
export function sendPick(civId: string, leaderId: string): void {
  link?.send({ t: 'pick', civId, leaderId });
}

/** Запрет державы в лобби */
export function sendBan(civId: string): void {
  link?.send({ t: 'ban', civId });
}

/** Хост: гандикап новичка для места */
export function sendBeginner(seat: number, on: boolean): void {
  link?.send({ t: 'beginner', seat, on });
}
