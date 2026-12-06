import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { PROTOCOL_VERSION, type ServerMessage } from '@ck/shared';
import { createServer } from '../src/server';

let port = 0;
const { httpServer, wss } = createServer();

beforeAll(async () => {
  await new Promise<void>((r) => httpServer.listen(0, r));
  port = (httpServer.address() as AddressInfo).port;
});

afterAll(async () => {
  wss.close();
  await new Promise<void>((r) => httpServer.close(() => r()));
});

describe('сервер', () => {
  it('/health отвечает', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });

  it('hello → welcome, ping → pong', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const msgs: ServerMessage[] = [];
    await new Promise<void>((resolve) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ t: 'hello', protocol: PROTOCOL_VERSION, nick: 'a', token: 't' }));
        ws.send(JSON.stringify({ t: 'ping', n: 7 }));
      });
      ws.on('message', (d) => {
        msgs.push(JSON.parse(String(d)));
        if (msgs.length === 2) resolve();
      });
    });
    ws.close();
    expect(msgs[0]?.t).toBe('welcome');
    expect(msgs[1]).toEqual({ t: 'pong', n: 7 });
  });
});
