import crypto from 'node:crypto';
import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  LOCKSTEP_PROTOCOL,
  ROOM_CODE_ALPHABET,
  isLockstepClientMessage,
  type LockstepServerMessage,
} from '@ck/shared';

/**
 * Сервер-ретранслятор lockstep (каркас, DESIGN.md D9; полностью — этап M11):
 * комнаты по коду, места, пересылка команд с номером тика, сверка хэшей состояния.
 */
export const SERVER_VERSION = '0.3.0';
const MAX_MESSAGE_BYTES = 16 * 1024;
const MAX_SEATS = 12;

interface Room {
  code: string;
  peers: { ws: WebSocket; nick: string }[];
  hashes: Map<number, string>;
}

export function createServer() {
  const rooms = new Map<string, Room>();

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(
        JSON.stringify({ ok: true, version: SERVER_VERSION, protocol: LOCKSTEP_PROTOCOL, rooms: rooms.size }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const newCode = () => {
    for (;;) {
      let c = '';
      for (let i = 0; i < 5; i++) c += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
      if (!rooms.has(c)) return c;
    }
  };

  const wss = new WebSocketServer({ server: httpServer, maxPayload: MAX_MESSAGE_BYTES });
  wss.on('connection', (ws) => {
    let nick = '';
    let room: Room | null = null;
    const send = (m: LockstepServerMessage, to: WebSocket = ws) => {
      if (to.readyState === to.OPEN) to.send(JSON.stringify(m));
    };
    const broadcast = (m: LockstepServerMessage) => room?.peers.forEach((p) => send(m, p.ws));
    const seatInfo = () => {
      if (!room) return;
      const seats = room.peers.map((p) => p.nick);
      room.peers.forEach((p, seat) => send({ t: 'room', code: room!.code, seat, seats }, p.ws));
    };

    ws.on('message', (raw) => {
      let m: unknown;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return ws.close(1008, 'policy');
      }
      if (!isLockstepClientMessage(m)) return ws.close(1008, 'policy');
      if (m.t === 'hello') {
        if (m.protocol !== LOCKSTEP_PROTOCOL) return send({ t: 'error', key: 'net.versionMismatch' });
        nick = m.nick.trim() || 'Игрок';
        return send({ t: 'welcome', protocol: LOCKSTEP_PROTOCOL });
      }
      if (!nick) return send({ t: 'error', key: 'net.notHello' });
      if (m.t === 'create' || m.t === 'join') {
        if (room) return send({ t: 'error', key: 'net.alreadyInRoom' });
        const r: Room | undefined =
          m.t === 'create'
            ? { code: newCode(), peers: [], hashes: new Map() }
            : rooms.get(m.code.toUpperCase());
        if (!r) return send({ t: 'error', key: 'net.noRoom' });
        if (r.peers.length >= MAX_SEATS) return send({ t: 'error', key: 'net.roomFull' });
        rooms.set(r.code, r);
        r.peers.push({ ws, nick });
        room = r;
        return seatInfo();
      }
      if (!room) return send({ t: 'error', key: 'net.noRoom' });
      const seat = room.peers.findIndex((p) => p.ws === ws);
      if (m.t === 'cmd') return broadcast({ t: 'cmd', seat, tick: m.tick, data: m.data });
      // Сверка хэшей: первый пришедший хэш тика — эталон
      const ref = room.hashes.get(m.tick);
      if (ref === undefined) room.hashes.set(m.tick, m.hash);
      else if (ref !== m.hash) broadcast({ t: 'desync', tick: m.tick });
      if (room.hashes.size > 64) room.hashes.delete(room.hashes.keys().next().value!);
    });

    ws.on('close', () => {
      if (!room) return;
      room.peers = room.peers.filter((p) => p.ws !== ws);
      if (room.peers.length === 0) rooms.delete(room.code);
      else seatInfo();
    });
  });

  return { httpServer, wss, rooms };
}
