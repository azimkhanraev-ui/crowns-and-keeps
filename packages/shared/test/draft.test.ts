import { describe, expect, it } from 'vitest';
import {
  GameHost,
  PROTOCOL_VERSION,
  applyBan,
  applyPick,
  finalChoices,
  findLeader,
  initPicks,
  viewPicks,
  pickSpread,
  portraitSvg,
  CIVS,
  type ClientMessage,
  type PickRules,
  type RoomOptions,
  type ServerMessage,
} from '../src';

const rules = (p: Partial<PickRules> = {}): PickRules => ({
  gameLength: 'world',
  pickMode: 'free',
  bans: 0,
  blind: false,
  duplicates: false,
  ...p,
});

describe('выбор держав: логика', () => {
  it('свободный выбор: занятая держава недоступна, повторы — по настройке', () => {
    const r = rules();
    const s = initPicks(r, 2);
    expect(s.phase).toBe('pick');
    expect(applyPick(s, r, 0, 'rome', 'caesar')).toBeNull();
    expect(applyPick(s, r, 1, 'rome', 'augustus')).toBe('net.civTaken');
    expect(applyPick(s, r, 0, 'egypt', 'ramesses')).toBe('net.alreadyPicked');
    expect(applyPick(s, r, 1, 'egypt', 'ramesses')).toBeNull();
    expect(s.phase).toBe('done');

    const rd = rules({ duplicates: true });
    const d = initPicks(rd, 2);
    applyPick(d, rd, 0, 'rome', 'caesar');
    expect(applyPick(d, rd, 1, 'rome', 'caesar')).toBeNull();
  });

  it('правитель вне эпох партии недоступен', () => {
    const r = rules({ gameLength: 'medieval' });
    const s = initPicks(r, 1);
    expect(applyPick(s, r, 0, 'rome', 'caesar')).toBe('net.leaderOutOfRange');
    expect(applyPick(s, r, 0, 'franks', 'charlemagne')).toBeNull();
  });

  it('драфт: баны по кругу, затем выбор строго по очереди', () => {
    const r = rules({ pickMode: 'draft', bans: 1 });
    const s = initPicks(r, 3);
    expect(s.phase).toBe('ban');
    expect(applyBan(s, r, 1, 'rome')).toBe('net.notYourTurn');
    expect(applyBan(s, r, 0, 'rome')).toBeNull();
    expect(applyBan(s, r, 1, 'rome')).toBe('net.civBanned');
    expect(applyBan(s, r, 1, 'mongols')).toBeNull();
    expect(applyBan(s, r, 2, 'france')).toBeNull();
    expect(s.phase).toBe('pick');
    expect(s.turn).toBe(0);
    expect(applyPick(s, r, 1, 'egypt', 'ramesses')).toBe('net.notYourTurn');
    expect(applyPick(s, r, 0, 'rome', 'augustus')).toBe('net.civBanned');
    expect(applyPick(s, r, 0, 'egypt', 'ramesses')).toBeNull();
    expect(s.turn).toBe(1);
    applyPick(s, r, 1, 'japan', 'nobunaga');
    applyPick(s, r, 2, 'persia', 'cyrus');
    expect(s.phase).toBe('done');
    // Забаненные не достаются ботам
    for (const c of finalChoices(s, r, 6, 'seed'))
      expect(['rome', 'mongols', 'france']).not.toContain(c.civId);
  });

  it('слепой выбор: чужие выборы скрыты до конца, видно только «зафиксировано»', () => {
    const r = rules({ blind: true });
    const s = initPicks(r, 2);
    applyPick(s, r, 0, 'rome', 'caesar');
    expect(viewPicks(s, r, 1).seats[0]).toEqual({ choice: null, locked: true });
    expect(viewPicks(s, r, 0).seats[0]!.choice).toEqual({ civId: 'rome', leaderId: 'caesar' });
    applyPick(s, r, 1, 'egypt', 'ramesses');
    expect(viewPicks(s, r, 1).seats[0]!.choice).toEqual({ civId: 'rome', leaderId: 'caesar' });
  });

  it('случайные режимы: без выбора; без повторов — разные державы, детерминированно', () => {
    const r = rules({ pickMode: 'randomUnique' });
    const s = initPicks(r, 3);
    expect(s.phase).toBe('done');
    const a = finalChoices(s, r, 5, 'x');
    expect(new Set(a.map((c) => c.civId)).size).toBe(8);
    expect(finalChoices(s, r, 5, 'x')).toEqual(a);
    const rr = rules({ pickMode: 'random' });
    for (const c of finalChoices(initPicks(rr, 2), rr, 3, 'y'))
      expect(findLeader(c.civId, c.leaderId)).toBeDefined();
  });
});

describe('выбор держав в комнате (через хоста)', () => {
  function setup(opts: Partial<RoomOptions>) {
    let seq = 0;
    const host = new GameHost(
      { randomInt: (n) => seq++ % n, randomSeed: () => `s${seq++}`, now: () => 0 },
      { version: 'test', fixedRoom: 'ABCDE' },
    );
    const client = (owner: boolean, nick: string) => {
      const got: ServerMessage[] = [];
      const s = host.open(
        (m) => got.push(m),
        () => {},
        owner,
      );
      const send = (m: ClientMessage) => s.receive(JSON.stringify(m));
      const last = <T extends ServerMessage['t']>(t: T) =>
        [...got].reverse().find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined;
      send({ t: 'hello', protocol: PROTOCOL_VERSION, nick, token: nick.padEnd(20, 'x') });
      return { send, last, got };
    };
    const options: RoomOptions = {
      mapSize: 'tiny',
      worldType: 'plains',
      bots: 1,
      fogOfWar: true,
      ...rules(),
      ...opts,
    };
    const own = client(true, 'host');
    own.send({ t: 'create', options });
    const guest = client(false, 'guest');
    guest.send({ t: 'join', code: 'ABCDE' });
    return { host, own, guest };
  }

  it('старт ждёт выбора; партия начинается с выбранными державами; гандикап новичка', () => {
    const { host, own, guest } = setup({ blind: true });
    own.send({ t: 'start' });
    expect(own.last('error')?.code).toBe('net.picksPending');
    own.send({ t: 'pick', civId: 'rome', leaderId: 'caesar' });
    // Гость не видит выбор хоста при слепом выборе
    expect(guest.last('room')!.room.picks.seats[0]).toEqual({ choice: null, locked: true });
    guest.send({ t: 'pick', civId: 'rome', leaderId: 'augustus' });
    expect(guest.last('error')?.code).toBe('net.civTaken');
    guest.send({ t: 'beginner', seat: 1, on: true });
    expect(guest.last('error')?.code).toBe('net.notHost');
    own.send({ t: 'beginner', seat: 1, on: true });
    guest.send({ t: 'pick', civId: 'japan', leaderId: 'nobunaga' });
    expect(guest.last('room')!.room.picks.seats[0]!.choice).toEqual({ civId: 'rome', leaderId: 'caesar' });
    expect(guest.last('room')!.room.dataHash).toMatch(/\w+/);
    own.send({ t: 'start' });
    const state = host.rooms.roomOf('host'.padEnd(20, 'x'))!.state!;
    expect(state.players[0]).toMatchObject({ civId: 'rome', leaderId: 'caesar', handicap: false });
    expect(state.players[1]).toMatchObject({ civId: 'japan', leaderId: 'nobunaga', handicap: true });
    expect(findLeader(state.players[2]!.civId, state.players[2]!.leaderId)).toBeDefined();
    expect(['rome', 'japan']).not.toContain(state.players[2]!.civId);
  });

  it('новый игрок в лобби сбрасывает выбор; плохие сообщения не роняют хоста', () => {
    const { own, guest } = setup({ pickMode: 'draft', bans: 1 });
    guest.send({ t: 'ban', civId: 'rome' });
    expect(guest.last('error')?.code).toBe('net.notYourTurn');
    own.send({ t: 'ban', civId: 'rome' });
    expect(own.last('room')!.room.picks.bans).toEqual(['rome']);
    own.send({ t: 'pick', civId: 42 } as unknown as ClientMessage);
    expect(own.last('error')?.code).toBe('net.badMessage');
    guest.send({ t: 'leave' });
    expect(own.last('room')!.room.picks).toMatchObject({ phase: 'ban', bans: [] });
  });
});

describe('лобби: предупреждение о балансе и портреты', () => {
  it('разброс силы считается по эпохам партии', () => {
    expect(pickSpread([], 'world')).toBe(0);
    const n = pickSpread(
      [
        { civId: 'macedon', leaderId: 'alexander' },
        { civId: 'persia', leaderId: 'cyrus' },
      ],
      'antiquity',
    );
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThanOrEqual(20);
  });

  it('у каждого правителя есть процедурный портрет', () => {
    for (const civ of CIVS)
      for (const l of civ.leaders) {
        const svg = portraitSvg({ civId: civ.id, leaderId: l.id, color: civ.color, uid: l.id });
        expect(svg.startsWith('<svg')).toBe(true);
      }
  });
});
