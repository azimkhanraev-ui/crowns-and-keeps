import crypto from 'node:crypto';
import {
  MAP_SIZES,
  ONLINE_LIMITS,
  ROOM_CODE_ALPHABET,
  WORLD_TYPES,
  allHumansEnded,
  applyCommand,
  createGame,
  defaultSettings,
  getPlayerView,
  resolveTurn,
  type Command,
  type GameEvent,
  type GameSettings,
  type GameState,
  type RoomInfo,
  type RoomOptions,
  type ServerMessage,
} from '@ck/shared';

/**
 * Комнаты сетевой игры. Сервер авторитетен: партия живёт только здесь, клиенты шлют команды
 * и получают свой вид карты (туман войны соблюдается на сервере).
 * Ходы одновременные: когда все подключённые люди завершили ход, ходят боты и начинается новый ход.
 */

/** Соединение с точки зрения комнат: куда слать сообщения. */
export interface Peer {
  token: string;
  nick: string;
  send(msg: ServerMessage): void;
}

interface Seat {
  token: string;
  nick: string;
  peer: Peer | null;
  playerId: number;
}

export interface Room {
  code: string;
  options: RoomOptions;
  seats: Seat[];
  hostToken: string;
  state: GameState | null;
  /** Когда комната опустела (для уборки) */
  emptySince: number | null;
}

export const ROOM_TTL_MS = 10 * 60 * 1000;

export class Rooms {
  private rooms = new Map<string, Room>();
  /** token → код комнаты */
  private byToken = new Map<string, string>();

  constructor(private now: () => number = Date.now) {}

  get size(): number {
    return this.rooms.size;
  }

  roomOf(token: string): Room | undefined {
    const code = this.byToken.get(token);
    return code ? this.rooms.get(code) : undefined;
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < ONLINE_LIMITS.codeLength; i++)
        code += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  create(peer: Peer, options: RoomOptions): void {
    this.leave(peer);
    const code = this.newCode();
    const room: Room = {
      code,
      options,
      seats: [{ token: peer.token, nick: peer.nick, peer, playerId: 0 }],
      hostToken: peer.token,
      state: null,
      emptySince: null,
    };
    this.rooms.set(code, room);
    this.byToken.set(peer.token, code);
    this.broadcastRoom(room);
  }

  join(peer: Peer, code: string): string | null {
    const room = this.rooms.get(code);
    if (!room) return 'net.noRoom';
    const existing = room.seats.find((s) => s.token === peer.token);
    if (existing) {
      this.attach(room, existing, peer);
      return null;
    }
    if (room.state) return 'net.alreadyStarted';
    if (room.seats.length >= ONLINE_LIMITS.maxHumans) return 'net.roomFull';
    this.leave(peer);
    room.seats.push({ token: peer.token, nick: peer.nick, peer, playerId: room.seats.length });
    room.emptySince = null;
    this.byToken.set(peer.token, code);
    this.broadcastRoom(room);
    return null;
  }

  /** Повторное подключение с тем же токеном: вернуть игрока в его комнату. */
  resume(peer: Peer): void {
    const room = this.roomOf(peer.token);
    const seat = room?.seats.find((s) => s.token === peer.token);
    if (room && seat) this.attach(room, seat, peer);
  }

  private attach(room: Room, seat: Seat, peer: Peer): void {
    seat.peer = peer;
    room.emptySince = null;
    this.broadcastRoom(room);
    if (room.state) this.sendState(room, seat, []);
  }

  /** Явный выход из комнаты. В начатой партии место остаётся за игроком (можно вернуться по коду). */
  leave(peer: Peer): void {
    const room = this.roomOf(peer.token);
    if (!room) return;
    const seat = room.seats.find((s) => s.token === peer.token);
    if (!seat) return;
    if (room.state) {
      seat.peer = null;
    } else {
      room.seats = room.seats.filter((s) => s !== seat);
      room.seats.forEach((s, i) => (s.playerId = i));
      this.byToken.delete(peer.token);
      if (room.hostToken === peer.token && room.seats[0]) room.hostToken = room.seats[0].token;
    }
    peer.send({ t: 'left' });
    this.afterPresenceChange(room);
  }

  /** Соединение оборвалось. */
  disconnect(peer: Peer): void {
    const room = this.roomOf(peer.token);
    const seat = room?.seats.find((s) => s.token === peer.token);
    if (!room || !seat || seat.peer !== peer) return;
    seat.peer = null;
    this.afterPresenceChange(room);
  }

  private afterPresenceChange(room: Room): void {
    if (room.seats.length === 0 || room.seats.every((s) => !s.peer)) {
      room.emptySince ??= this.now();
      if (room.seats.length === 0) this.rooms.delete(room.code);
      return;
    }
    this.broadcastRoom(room);
    // Ушедший игрок не должен держать остальных
    if (room.state) this.maybeAdvance(room, []);
  }

  start(peer: Peer): string | null {
    const room = this.roomOf(peer.token);
    if (!room) return 'net.noRoom';
    if (room.hostToken !== peer.token) return 'net.notHost';
    if (room.state) return 'net.alreadyStarted';
    if (room.seats.length + room.options.bots < 2) return 'net.needPlayers';
    room.state = createGame(buildSettings(room));
    for (const s of room.seats) this.sendState(room, s, []);
    this.broadcastRoom(room);
    return null;
  }

  command(peer: Peer, cmd: Command): string | null {
    const room = this.roomOf(peer.token);
    const seat = room?.seats.find((s) => s.token === peer.token);
    if (!room || !seat) return 'net.noRoom';
    if (!room.state) return 'net.notStarted';
    const res = applyCommand(room.state, seat.playerId, cmd);
    if (!res.ok) return res.error;
    if (!this.maybeAdvance(room, res.events, seat)) {
      // Ход не закончился: автору — его события, остальным — обновлённый вид (передвижения, готовность)
      for (const s of room.seats) this.sendState(room, s, s === seat ? res.events : []);
    }
    return null;
  }

  /** Если все подключённые люди готовы — ходы ботов и новый ход. Возвращает true, если ход сменился. */
  private maybeAdvance(room: Room, events: GameEvent[], author?: Seat): boolean {
    const state = room.state;
    if (!state) return false;
    const online = room.seats.filter((s) => s.peer);
    if (online.length === 0) return false;
    // Отключённые не задерживают партию
    for (const s of room.seats) {
      const p = state.players[s.playerId];
      if (!s.peer && p && p.alive && !p.endedTurn) applyCommand(state, s.playerId, { type: 'endTurn' });
    }
    if (!allHumansEnded(state)) return false;
    const all: GameEvent[] = [];
    for (const p of state.players) {
      if (!p.alive || p.endedTurn) continue;
      const r = applyCommand(state, p.id, { type: 'endTurn' });
      if (r.ok) all.push(...r.events);
    }
    all.push(...resolveTurn(state));
    for (const s of room.seats) this.sendState(room, s, s === author ? [...events, ...all] : all);
    return true;
  }

  private sendState(room: Room, seat: Seat, events: GameEvent[]): void {
    if (!room.state || !seat.peer) return;
    seat.peer.send({ t: 'state', view: getPlayerView(room.state, seat.playerId), events });
  }

  info(room: Room, token: string): RoomInfo {
    return {
      code: room.code,
      you: room.seats.findIndex((s) => s.token === token),
      seats: room.seats.map((s) => ({
        nick: s.nick,
        online: !!s.peer,
        host: s.token === room.hostToken,
        playerId: room.state ? s.playerId : undefined,
      })),
      options: room.options,
      started: !!room.state,
    };
  }

  private broadcastRoom(room: Room): void {
    for (const s of room.seats) s.peer?.send({ t: 'room', room: this.info(room, s.token) });
  }

  /** Удаляет комнаты, пустующие дольше TTL. */
  sweep(): number {
    let removed = 0;
    for (const room of this.rooms.values()) {
      if (room.emptySince !== null && this.now() - room.emptySince > ROOM_TTL_MS) {
        for (const s of room.seats) this.byToken.delete(s.token);
        this.rooms.delete(room.code);
        removed++;
      }
    }
    return removed;
  }
}

/** Настройки партии комнаты: люди — по местам, затем боты; зерно — случайное. */
export function buildSettings(room: Room): GameSettings {
  const base = defaultSettings(crypto.randomBytes(8).toString('hex'));
  const size = MAP_SIZES[room.options.mapSize];
  const worlds = WORLD_TYPES.filter((w) => w !== 'random');
  const worldType =
    room.options.worldType === 'random' ? worlds[crypto.randomInt(worlds.length)]! : room.options.worldType;
  const human = base.players[0]!;
  const bot = base.players[1]!;
  return {
    ...base,
    mapSize: room.options.mapSize,
    width: size.width,
    height: size.height,
    worldType,
    fogOfWar: room.options.fogOfWar,
    players: [
      ...room.seats.map((s) => ({ ...human, name: s.nick })),
      ...Array.from({ length: room.options.bots }, (_, i) => ({ ...bot, name: `Бот ${i + 1}` })),
    ],
  };
}
