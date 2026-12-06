import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '@ck/shared';
import { createServer } from '../src/server';
import { Rooms, ROOM_TTL_MS, type Peer, type RoomsEnv } from '@ck/shared';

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

/** Тестовый клиент: копит сообщения, умеет ждать нужное. */
class Client {
  ws: WebSocket;
  msgs: ServerMessage[] = [];
  private waiters: (() => void)[] = [];
  constructor(
    public token: string,
    public nick = 'Игрок',
  ) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}`);
    this.ws.on('message', (d) => {
      this.msgs.push(JSON.parse(String(d)) as ServerMessage);
      for (const w of this.waiters.splice(0)) w();
    });
  }
  async open() {
    await new Promise<void>((r) => this.ws.once('open', () => r()));
    this.send({ t: 'hello', protocol: PROTOCOL_VERSION, nick: this.nick, token: this.token });
    await this.next('welcome');
    return this;
  }
  send(m: ClientMessage) {
    this.ws.send(JSON.stringify(m));
  }
  /** Ждёт ближайшее непрочитанное сообщение типа t (более ранние сообщения других типов отбрасываются). */
  async next<T extends ServerMessage['t']>(t: T, timeout = 3000): Promise<Extract<ServerMessage, { t: T }>> {
    const deadline = Date.now() + timeout;
    for (;;) {
      const i = this.msgs.findIndex((m) => m.t === t);
      if (i >= 0) return this.msgs.splice(0, i + 1)[i] as Extract<ServerMessage, { t: T }>;
      if (Date.now() > deadline) throw new Error(`не дождались ${t}`);
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }
  close() {
    this.ws.close();
  }
}

/** Пропускает промежуточные состояния до нужного хода. */
async function waitTurn(c: Client, turn: number) {
  for (;;) {
    const s = await c.next('state');
    if (s.view.turn >= turn) return s;
  }
}

const tok = (s: string) => s.padEnd(20, 'x');
const OPTS = {
  mapSize: 'tiny',
  worldType: 'plains',
  bots: 1,
  fogOfWar: true,
  gameLength: 'world',
  pickMode: 'randomUnique',
  bans: 0,
  blind: false,
  duplicates: false,
} as const;

describe('сервер', () => {
  it('/health отвечает', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; protocol: number };
    expect(body.ok).toBe(true);
    expect(body.protocol).toBe(PROTOCOL_VERSION);
  });

  it('ping → pong; без hello комнаты недоступны; чужой протокол отклоняется', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise<void>((r) => ws.once('open', () => r()));
    const got: ServerMessage[] = [];
    ws.on('message', (d) => got.push(JSON.parse(String(d)) as ServerMessage));
    ws.send(JSON.stringify({ t: 'ping', n: 7 }));
    ws.send(JSON.stringify({ t: 'create', options: OPTS }));
    ws.send(JSON.stringify({ t: 'hello', protocol: 999, nick: 'a', token: tok('old') }));
    await new Promise((r) => setTimeout(r, 200));
    expect(got).toEqual([
      { t: 'pong', n: 7 },
      { t: 'error', code: 'net.helloFirst' },
      { t: 'error', code: 'net.protocolMismatch' },
    ]);
    ws.close();
  });

  it('комната: создание, вход по коду, старт, ходы, общий конец хода', async () => {
    const a = await new Client(tok('alice'), 'Алиса').open();
    const b = await new Client(tok('bob'), '').open();
    a.send({ t: 'create', options: OPTS });
    const { room } = await a.next('room');
    expect(room.code).toMatch(/^[A-Z]{5}$/);
    expect(room.seats[0]).toMatchObject({ nick: 'Алиса', host: true });

    b.send({ t: 'join', code: room.code.toLowerCase(), nick: '  Боб  ' });
    const rb = await b.next('room');
    expect(rb.room.seats.map((s) => s.nick)).toEqual(['Алиса', 'Боб']);
    expect(rb.room.you).toBe(1);

    b.send({ t: 'start' });
    expect((await b.next('error')).code).toBe('net.notHost');

    a.send({ t: 'start' });
    const sa = await a.next('state');
    const sb = await b.next('state');
    expect(sa.view.me).toBe(0);
    expect(sb.view.me).toBe(1);
    expect(sa.view.players).toHaveLength(3); // двое людей + бот
    expect(sa.view.turn).toBe(0);

    // Нельзя ходить чужим отрядом
    const bobUnit = sb.view.units.find((u) => u.owner === 1)!;
    a.send({ t: 'cmd', cmd: { type: 'moveUnit', unitId: bobUnit.id, to: bobUnit.tile + 1 } });
    expect((await a.next('error')).code).toBe('error.notYourUnit');

    // Алиса закончила ход — ход ещё не сменился, Боб видит её готовность
    a.send({ t: 'cmd', cmd: { type: 'endTurn' } });
    const mid = await b.next('state');
    expect(mid.view.turn).toBe(0);
    expect(mid.view.players[0]!.endedTurn).toBe(true);

    // Боб тоже — новый ход у обоих
    b.send({ t: 'cmd', cmd: { type: 'endTurn' } });
    expect((await waitTurn(b, 1)).view.turn).toBe(1);
    expect((await waitTurn(a, 1)).view.turn).toBe(1);

    // Вход в начатую партию закрыт для новых игроков
    const c = await new Client(tok('carol')).open();
    c.send({ t: 'join', code: room.code });
    expect((await c.next('error')).code).toBe('net.alreadyStarted');
    c.close();

    // Боб отключился: Алиса не ждёт его
    b.close();
    await a.next('room');
    a.send({ t: 'cmd', cmd: { type: 'endTurn' } });
    expect((await waitTurn(a, 2)).view.turn).toBe(2);

    // Боб вернулся с тем же токеном — сразу получает комнату и партию
    const b2 = new Client(tok('bob'), 'Боб');
    await b2.open();
    expect((await b2.next('room')).room.started).toBe(true);
    expect((await b2.next('state')).view.turn).toBe(2);
    a.close();
    b2.close();
  });

  it('неверные данные не ломают сервер', async () => {
    const a = await new Client(tok('dave')).open();
    a.send({ t: 'create', options: { ...OPTS, bots: 99 } } as unknown as ClientMessage);
    expect((await a.next('error')).code).toBe('net.badMessage');
    a.send({ t: 'join', code: 'ZZZZZ' });
    expect((await a.next('error')).code).toBe('net.noRoom');
    a.send({ t: 'cmd', cmd: { type: 'moveUnit', unitId: 1, to: 2 } });
    expect((await a.next('error')).code).toBe('net.noRoom');
    a.close();
  });
});

let seq = 0;
const env = (now: () => number = () => 0): RoomsEnv => ({
  randomInt: (n) => seq++ % n,
  randomSeed: () => `seed${seq++}`,
  now,
});

describe('комнаты', () => {
  const peer = (token: string): Peer & { got: ServerMessage[] } => {
    const got: ServerMessage[] = [];
    return { token, nick: token, send: (m) => got.push(m), got };
  };

  it('хост ушёл из лобби — хостом становится следующий; пустая комната удаляется', () => {
    const rooms = new Rooms(env());
    const a = peer('a');
    const b = peer('b');
    rooms.create(a, { ...OPTS });
    const code = rooms.roomOf('a')!.code;
    expect(rooms.join(b, code)).toBeNull();
    rooms.leave(a);
    expect(rooms.info(rooms.roomOf('b')!, 'b').seats[0]).toMatchObject({ nick: 'b', host: true });
    rooms.leave(b);
    expect(rooms.size).toBe(0);
  });

  it('брошенная партия удаляется по истечении срока', () => {
    let t = 0;
    const rooms = new Rooms(env(() => t));
    const a = peer('a');
    rooms.create(a, { ...OPTS });
    expect(rooms.start(a)).toBeNull();
    rooms.disconnect(a);
    t = ROOM_TTL_MS - 1;
    expect(rooms.sweep()).toBe(0);
    t = ROOM_TTL_MS + 1;
    expect(rooms.sweep()).toBe(1);
    expect(rooms.size).toBe(0);
  });

  it('одному без ботов начать нельзя', () => {
    const rooms = new Rooms(env());
    const a = peer('a');
    rooms.create(a, { ...OPTS, bots: 0 });
    expect(rooms.start(a)).toBe('net.needPlayers');
  });
});
