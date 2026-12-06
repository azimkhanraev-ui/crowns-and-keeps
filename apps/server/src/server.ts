import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { PROTOCOL_VERSION, isClientMessage, type ServerMessage } from '@ck/shared';

export const SERVER_VERSION = '0.1.0';

/** Простой лимит: не больше N сообщений за окно на одно соединение. */
const RATE_WINDOW_MS = 5000;
const RATE_MAX = 60;
const MAX_MESSAGE_BYTES = 64 * 1024;

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

export function createServer() {
  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, version: SERVER_VERSION, protocol: PROTOCOL_VERSION }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server: httpServer, maxPayload: MAX_MESSAGE_BYTES });

  wss.on('connection', (ws) => {
    let windowStart = Date.now();
    let count = 0;

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart > RATE_WINDOW_MS) {
        windowStart = now;
        count = 0;
      }
      if (++count > RATE_MAX) {
        send(ws, { t: 'error', code: 'rateLimited' });
        ws.close(1008, 'rate limit');
        return;
      }
      let msg: unknown;
      try {
        msg = JSON.parse(String(data));
      } catch {
        send(ws, { t: 'error', code: 'badJson' });
        return;
      }
      if (!isClientMessage(msg)) {
        send(ws, { t: 'error', code: 'badMessage' });
        return;
      }
      switch (msg.t) {
        case 'hello':
          if (msg.protocol !== PROTOCOL_VERSION) {
            send(ws, { t: 'error', code: 'protocolMismatch' });
            return;
          }
          send(ws, { t: 'welcome', protocol: PROTOCOL_VERSION, serverVersion: SERVER_VERSION });
          break;
        case 'ping':
          send(ws, { t: 'pong', n: msg.n });
          break;
      }
    });
  });

  return { httpServer, wss };
}
