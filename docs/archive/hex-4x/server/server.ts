import crypto from 'node:crypto';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { GameHost, PROTOCOL_VERSION, type ServerMessage } from '@ck/shared';

/**
 * Выделенный сервер (необязателен: по умолчанию сервером служит игра того, кто создал комнату).
 * Полезен для постоянных публичных комнат и игры без хоста.
 */
export const SERVER_VERSION = '0.2.0';

const MAX_MESSAGE_BYTES = 64 * 1024;
const SWEEP_MS = 60 * 1000;

export function createServer() {
  const host = new GameHost(
    {
      randomInt: (n) => crypto.randomInt(n),
      randomSeed: () => crypto.randomBytes(8).toString('hex'),
      now: () => Date.now(),
    },
    { version: SERVER_VERSION },
  );
  const rooms = host.rooms;

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, {
        'content-type': 'application/json',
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
    const send = (m: ServerMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
    };
    const session = host.open(send, () => ws.close(1008, 'policy'));
    ws.on('message', (data) => session.receive(String(data)));
    ws.on('close', () => session.close());
  });

  return { httpServer, wss, rooms };
}
