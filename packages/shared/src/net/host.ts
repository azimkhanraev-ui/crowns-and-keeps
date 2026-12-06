import {
  ONLINE_LIMITS,
  PROTOCOL_VERSION,
  isClientMessage,
  isRoomOptions,
  normalizeRoomCode,
  type ServerMessage,
} from './protocol';
import { Rooms, type Peer, type RoomsEnv } from './rooms';

/**
 * Хост сетевой игры без привязки к транспорту: выделенный сервер (WebSocket)
 * и игра хоста (WebRTC) используют один и тот же код.
 * Каждое соединение — сессия: в неё приходят сырые сообщения, наружу уходят ServerMessage.
 */

const RATE_WINDOW_MS = 5000;
const RATE_MAX = 60;

export interface HostOptions {
  /** Версия, которую хост сообщает клиентам */
  version: string;
  /** Хост держит одну комнату с этим кодом (P2P); без него — сколько угодно комнат (сервер) */
  fixedRoom?: string;
}

export interface Session {
  /** Сырой текст сообщения от клиента */
  receive(raw: string): void;
  /** Соединение закрылось */
  close(): void;
}

export function cleanNick(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s.slice(0, ONLINE_LIMITS.nickMax) || 'Игрок';
}

const isToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(v);

export class GameHost {
  readonly rooms: Rooms;

  constructor(
    private env: RoomsEnv,
    private opts: HostOptions,
  ) {
    this.rooms = new Rooms(env);
  }

  /**
   * Новое соединение. send — отправка клиенту, hangup — разорвать соединение.
   * owner — собственный игрок P2P-хоста: только он создаёт комнату (с кодом fixedRoom).
   */
  open(send: (m: ServerMessage) => void, hangup: () => void, owner = false): Session {
    let windowStart = this.env.now();
    let count = 0;
    let peer: Peer | null = null;
    const rooms = this.rooms;
    const { fixedRoom } = this.opts;

    const receive = (raw: string) => {
      const now = this.env.now();
      if (now - windowStart > RATE_WINDOW_MS) {
        windowStart = now;
        count = 0;
      }
      if (++count > RATE_MAX) {
        send({ t: 'error', code: 'net.rateLimited' });
        hangup();
        return;
      }
      let msg: unknown;
      try {
        msg = JSON.parse(raw);
      } catch {
        send({ t: 'error', code: 'net.badMessage' });
        return;
      }
      if (!isClientMessage(msg)) {
        send({ t: 'error', code: 'net.badMessage' });
        return;
      }
      if (msg.t === 'ping') {
        send({ t: 'pong', n: typeof msg.n === 'number' ? msg.n : 0 });
        return;
      }
      if (msg.t === 'hello') {
        if (msg.protocol !== PROTOCOL_VERSION) {
          send({ t: 'error', code: 'net.protocolMismatch' });
          hangup();
          return;
        }
        if (!isToken(msg.token)) {
          send({ t: 'error', code: 'net.badMessage' });
          return;
        }
        if (peer) rooms.disconnect(peer);
        peer = { token: msg.token, nick: cleanNick(msg.nick), send };
        send({ t: 'welcome', protocol: PROTOCOL_VERSION, serverVersion: this.opts.version });
        rooms.resume(peer);
        return;
      }
      if (!peer) {
        send({ t: 'error', code: 'net.helloFirst' });
        return;
      }
      // Имя могло измениться после подключения — берём актуальное из запроса
      if ((msg.t === 'create' || msg.t === 'join') && typeof msg.nick === 'string')
        peer.nick = cleanNick(msg.nick);
      let error: string | null = null;
      switch (msg.t) {
        case 'create':
          if (fixedRoom && !owner)
            error = 'net.badMessage'; // у P2P-хоста комнату создаёт только он сам
          else if (!isRoomOptions(msg.options)) error = 'net.badMessage';
          else rooms.create(peer, msg.options, fixedRoom);
          break;
        case 'join':
          if (typeof msg.code !== 'string') error = 'net.badMessage';
          else {
            const code = normalizeRoomCode(msg.code);
            error = fixedRoom && code !== fixedRoom ? 'net.noRoom' : rooms.join(peer, code);
          }
          break;
        case 'leave':
          rooms.leave(peer);
          break;
        case 'start':
          error = rooms.start(peer);
          break;
        case 'cmd':
          error = rooms.command(peer, msg.cmd);
          break;
        case 'ban':
          error = typeof msg.civId === 'string' ? rooms.ban(peer, msg.civId) : 'net.badMessage';
          break;
        case 'pick':
          error =
            typeof msg.civId === 'string' && typeof msg.leaderId === 'string'
              ? rooms.pick(peer, msg.civId, msg.leaderId)
              : 'net.badMessage';
          break;
        case 'beginner':
          error =
            Number.isInteger(msg.seat) && typeof msg.on === 'boolean'
              ? rooms.setBeginner(peer, msg.seat, msg.on)
              : 'net.badMessage';
          break;
      }
      if (error) send({ t: 'error', code: error });
    };

    return {
      receive: (raw) => {
        try {
          receive(raw);
        } catch {
          // Ошибка в одном сообщении не должна ронять хоста
          send({ t: 'error', code: 'net.badMessage' });
        }
      },
      close: () => {
        if (peer) rooms.disconnect(peer);
      },
    };
  }
}
