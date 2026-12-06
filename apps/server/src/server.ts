import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  ONLINE_LIMITS,
  PROTOCOL_VERSION,
  isClientMessage,
  isRoomOptions,
  normalizeRoomCode,
  type ServerMessage,
} from '@ck/shared';
import { Rooms, type Peer } from './rooms';

export const SERVER_VERSION = '0.2.0';

/** Простой лимит: не больше N сообщений за окно на одно соединение. */
const RATE_WINDOW_MS = 5000;
const RATE_MAX = 60;
const MAX_MESSAGE_BYTES = 64 * 1024;
const SWEEP_MS = 60 * 1000;

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function cleanNick(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s.slice(0, ONLINE_LIMITS.nickMax) || 'Игрок';
}

const isToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(v);

export function createServer() {
  const rooms = new Rooms();

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, {
        'content-type': 'application/json',
        // Страница «Серверы» и клиенты могут проверить доступность из браузера
        'access-control-allow-origin': '*',
      });
      res.end(
        JSON.stringify({ ok: true, version: SERVER_VERSION, protocol: PROTOCOL_VERSION, rooms: rooms.size }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server: httpServer, maxPayload: MAX_MESSAGE_BYTES });
  const sweeper = setInterval(() => rooms.sweep(), SWEEP_MS);
  sweeper.unref();
  wss.on('close', () => clearInterval(sweeper));

  wss.on('connection', (ws) => {
    let windowStart = Date.now();
    let count = 0;
    let peer: Peer | null = null;

    ws.on('close', () => {
      if (peer) rooms.disconnect(peer);
    });

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart > RATE_WINDOW_MS) {
        windowStart = now;
        count = 0;
      }
      if (++count > RATE_MAX) {
        send(ws, { t: 'error', code: 'net.rateLimited' });
        ws.close(1008, 'rate limit');
        return;
      }
      let msg: unknown;
      try {
        msg = JSON.parse(String(data));
      } catch {
        send(ws, { t: 'error', code: 'net.badMessage' });
        return;
      }
      if (!isClientMessage(msg)) {
        send(ws, { t: 'error', code: 'net.badMessage' });
        return;
      }
      if (msg.t === 'ping') {
        send(ws, { t: 'pong', n: typeof msg.n === 'number' ? msg.n : 0 });
        return;
      }
      if (msg.t === 'hello') {
        if (msg.protocol !== PROTOCOL_VERSION) {
          send(ws, { t: 'error', code: 'net.protocolMismatch' });
          ws.close(1008, 'protocol');
          return;
        }
        if (!isToken(msg.token)) {
          send(ws, { t: 'error', code: 'net.badMessage' });
          return;
        }
        if (peer) rooms.disconnect(peer);
        peer = { token: msg.token, nick: cleanNick(msg.nick), send: (m) => send(ws, m) };
        send(ws, { t: 'welcome', protocol: PROTOCOL_VERSION, serverVersion: SERVER_VERSION });
        rooms.resume(peer);
        return;
      }
      if (!peer) {
        send(ws, { t: 'error', code: 'net.helloFirst' });
        return;
      }
      // Имя могло измениться после подключения — берём актуальное из запроса
      if ((msg.t === 'create' || msg.t === 'join') && typeof msg.nick === 'string')
        peer.nick = cleanNick(msg.nick);
      let error: string | null = null;
      switch (msg.t) {
        case 'create':
          if (!isRoomOptions(msg.options)) error = 'net.badMessage';
          else rooms.create(peer, msg.options);
          break;
        case 'join':
          error =
            typeof msg.code === 'string' ? rooms.join(peer, normalizeRoomCode(msg.code)) : 'net.badMessage';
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
      }
      if (error) send(ws, { t: 'error', code: error });
    });
  });

  return { httpServer, wss, rooms };
}
