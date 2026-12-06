import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { LOCKSTEP_PROTOCOL, type LockstepClientMessage, type LockstepServerMessage } from '@ck/shared';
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

async function client(nick: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const inbox: LockstepServerMessage[] = [];
  ws.on('message', (d) => inbox.push(JSON.parse(String(d)) as LockstepServerMessage));
  await new Promise<void>((r) => ws.once('open', () => r()));
  const send = (m: LockstepClientMessage) => ws.send(JSON.stringify(m));
  const next = async <T extends LockstepServerMessage['t']>(t: T) => {
    for (let i = 0; i < 100; i++) {
      const k = inbox.findIndex((m) => m.t === t);
      if (k >= 0) return inbox.splice(0, k + 1)[k] as Extract<LockstepServerMessage, { t: T }>;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`нет ${t}`);
  };
  send({ t: 'hello', protocol: LOCKSTEP_PROTOCOL, nick });
  await next('welcome');
  return { ws, send, next };
}

describe('ретранслятор lockstep', () => {
  it('health отвечает', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/health`);
    expect(await r.json()).toMatchObject({ ok: true, protocol: LOCKSTEP_PROTOCOL });
  });

  it('комната по коду, команды доходят до всех, рассинхрон замечается', async () => {
    const a = await client('A');
    a.send({ t: 'create' });
    const { code } = await a.next('room');
    const b = await client('B');
    b.send({ t: 'join', code });
    expect((await b.next('room')).seat).toBe(1);
    b.send({ t: 'cmd', tick: 10, data: { type: 'stop' } });
    expect(await a.next('cmd')).toMatchObject({ seat: 1, tick: 10 });
    a.send({ t: 'hash', tick: 20, hash: 'aaa' });
    b.send({ t: 'hash', tick: 20, hash: 'bbb' });
    expect(await a.next('desync')).toMatchObject({ tick: 20 });
    a.ws.close();
    b.ws.close();
  });
});
