import { describe, expect, it } from 'vitest';
import { GameHost, PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../src';

/** Хост P2P-партии без сети: сессии обмениваются сообщениями в памяти. */
function setup() {
  let seq = 0;
  const host = new GameHost(
    { randomInt: (n) => seq++ % n, randomSeed: () => `s${seq++}`, now: () => 0 },
    { version: 'test', fixedRoom: 'ABCDE' },
  );
  const client = (owner = false) => {
    const got: ServerMessage[] = [];
    let closed = false;
    const s = host.open(
      (m) => got.push(m),
      () => (closed = true),
      owner,
    );
    const send = (m: ClientMessage) => s.receive(JSON.stringify(m));
    const last = <T extends ServerMessage['t']>(t: T) =>
      [...got].reverse().find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined;
    return { s, got, send, last, isClosed: () => closed };
  };
  const hello = (token: string, nick: string): ClientMessage => ({
    t: 'hello',
    protocol: PROTOCOL_VERSION,
    nick,
    token: token.padEnd(20, 'x'),
  });
  return { host, client, hello };
}

const OPTS = {
  mapSize: 'tiny',
  worldType: 'plains',
  bots: 0,
  fogOfWar: true,
  gameLength: 'world',
  pickMode: 'randomUnique',
  bans: 0,
  blind: false,
  duplicates: false,
} as const;

describe('хост P2P', () => {
  it('комнату с кодом хоста создаёт только его собственный игрок', () => {
    const { client, hello } = setup();
    const guest = client();
    guest.send(hello('guest', 'Гость'));
    guest.send({ t: 'create', options: OPTS });
    expect(guest.last('error')?.code).toBe('net.badMessage');

    const own = client(true);
    own.send(hello('owner', 'Хозяин'));
    own.send({ t: 'create', options: OPTS, nick: 'Хозяин' });
    expect(own.last('room')?.room.code).toBe('ABCDE');
  });

  it('гость входит только в комнату этого хоста; партия идёт, ходы сменяются', () => {
    const { client, hello } = setup();
    const own = client(true);
    own.send(hello('owner', 'Хозяин'));
    own.send({ t: 'create', options: OPTS });

    const guest = client();
    guest.send(hello('guest', ''));
    guest.send({ t: 'join', code: 'zzzzz', nick: 'Гость' });
    expect(guest.last('error')?.code).toBe('net.noRoom');
    guest.send({ t: 'join', code: 'abcde', nick: 'Гость' });
    expect(guest.last('room')?.room.seats.map((s) => s.nick)).toEqual(['Хозяин', 'Гость']);

    own.send({ t: 'start' });
    expect(own.last('state')?.view.me).toBe(0);
    expect(guest.last('state')?.view.me).toBe(1);

    own.send({ t: 'cmd', cmd: { type: 'endTurn' } });
    guest.send({ t: 'cmd', cmd: { type: 'endTurn' } });
    expect(own.last('state')?.view.turn).toBe(1);
    expect(guest.last('state')?.view.turn).toBe(1);
  });

  it('мусор и превышение лимита сообщений не роняют хоста', () => {
    const { client, hello } = setup();
    const c = client();
    c.s.receive('{не json');
    expect(c.last('error')?.code).toBe('net.badMessage');
    c.send({ t: 'start' });
    expect(c.last('error')?.code).toBe('net.helloFirst');
    c.send(hello('spam', 'Спамер'));
    for (let i = 0; i < 70; i++) c.send({ t: 'ping', n: i });
    expect(c.last('error')?.code).toBe('net.rateLimited');
    expect(c.isClosed()).toBe(true);
  });
});
