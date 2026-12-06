import type { GameSettings, GameState } from '../core/state';
import { MAP_SIZES, WORLD_TYPES } from '../data/settings';
import { allHumansEnded, applyCommand, type Command, type GameEvent } from '../rules/commands';
import { createGame, defaultSettings } from '../rules/game';
import { resolveTurn } from '../rules/turn';
import { getPlayerView } from '../rules/view';
import { hashValue } from '../core/hash';
import { CIVS } from '../data/civRegistry';
import { applyBan, applyPick, finalChoices, initPicks, needsPicks, viewPicks, type PickState } from './draft';
import {
  ONLINE_LIMITS,
  ROOM_CODE_ALPHABET,
  type RoomInfo,
  type RoomOptions,
  type ServerMessage,
} from './protocol';

/**
 * Комнаты сетевой игры. Хозяин партии (выделенный сервер или игра хоста) авторитетен: партия живёт только здесь, клиенты шлют команды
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
  beginner: boolean;
}

export interface Room {
  code: string;
  options: RoomOptions;
  seats: Seat[];
  hostToken: string;
  state: GameState | null;
  /** Выбор держав до старта */
  picks: PickState;
  /** Когда комната опустела (для уборки) */
  emptySince: number | null;
}

export const ROOM_TTL_MS = 10 * 60 * 1000;

/** Отпечаток данных держав (показывается в лобби: совпадают ли данные у всех) */
export const CIVS_DATA_HASH = hashValue(CIVS);

/** Источники случайности и времени (ядро не трогает Math.random и Date.now само). */
export interface RoomsEnv {
  /** Случайное целое 0 ≤ x < n */
  randomInt(n: number): number;
  /** Случайное зерно партии */
  randomSeed(): string;
  now(): number;
}

export class Rooms {
  private rooms = new Map<string, Room>();
  /** token → код комнаты */
  private byToken = new Map<string, string>();

  constructor(private env: RoomsEnv) {}

  private now(): number {
    return this.env.now();
  }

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
        code += ROOM_CODE_ALPHABET[this.env.randomInt(ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  /** Создаёт комнату. code — заранее выбранный код (P2P: он же адрес хоста), иначе случайный. */
  create(peer: Peer, options: RoomOptions, code: string = this.newCode()): string {
    this.leave(peer);
    const room: Room = {
      code,
      options,
      seats: [{ token: peer.token, nick: peer.nick, peer, playerId: 0, beginner: false }],
      hostToken: peer.token,
      state: null,
      picks: initPicks(options, 1),
      emptySince: null,
    };
    this.rooms.set(code, room);
    this.byToken.set(peer.token, code);
    this.broadcastRoom(room);
    return code;
  }

  /** Свободный код комнаты. */
  freeCode(): string {
    return this.newCode();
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
    room.seats.push({
      token: peer.token,
      nick: peer.nick,
      peer,
      playerId: room.seats.length,
      beginner: false,
    });
    // Состав изменился — выбор держав начинается заново
    room.picks = initPicks(room.options, room.seats.length);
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
      room.picks = initPicks(room.options, room.seats.length);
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
    if (needsPicks(room.options) && room.picks.phase !== 'done') return 'net.picksPending';
    room.state = createGame(buildSettings(room, this.env));
    for (const s of room.seats) this.sendState(room, s, []);
    this.broadcastRoom(room);
    return null;
  }

  /** Запрет державы (баны по кругу) */
  ban(peer: Peer, civId: string): string | null {
    const found = this.seatOf(peer);
    if (!found) return 'net.noRoom';
    if (found.room.state) return 'net.alreadyStarted';
    const err = applyBan(found.room.picks, found.room.options, found.index, civId);
    if (!err) this.broadcastRoom(found.room);
    return err;
  }

  /** Выбор державы и правителя (фиксируется сразу) */
  pick(peer: Peer, civId: string, leaderId: string): string | null {
    const found = this.seatOf(peer);
    if (!found) return 'net.noRoom';
    if (found.room.state) return 'net.alreadyStarted';
    const err = applyPick(found.room.picks, found.room.options, found.index, civId, leaderId);
    if (!err) this.broadcastRoom(found.room);
    return err;
  }

  /** Хост включает или выключает гандикап новичка для места */
  setBeginner(peer: Peer, seat: number, on: boolean): string | null {
    const room = this.roomOf(peer.token);
    if (!room) return 'net.noRoom';
    if (room.hostToken !== peer.token) return 'net.notHost';
    if (room.state) return 'net.alreadyStarted';
    const s = room.seats[seat];
    if (!s) return 'net.badMessage';
    s.beginner = on;
    this.broadcastRoom(room);
    return null;
  }

  private seatOf(peer: Peer): { room: Room; index: number } | null {
    const room = this.roomOf(peer.token);
    const index = room ? room.seats.findIndex((s) => s.token === peer.token) : -1;
    return room && index >= 0 ? { room, index } : null;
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
        beginner: s.beginner,
      })),
      options: room.options,
      started: !!room.state,
      picks: viewPicks(
        room.picks,
        room.options,
        room.seats.findIndex((s) => s.token === token),
      ),
      dataHash: CIVS_DATA_HASH,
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
export function buildSettings(room: Room, env: RoomsEnv): GameSettings {
  const base = defaultSettings(env.randomSeed());
  const size = MAP_SIZES[room.options.mapSize];
  const worlds = WORLD_TYPES.filter((w) => w !== 'random');
  const worldType =
    room.options.worldType === 'random' ? worlds[env.randomInt(worlds.length)]! : room.options.worldType;
  const human = base.players[0]!;
  const bot = base.players[1]!;
  const choices = finalChoices(room.picks, room.options, room.options.bots, base.seed);
  return {
    ...base,
    gameLength: room.options.gameLength,
    mapSize: room.options.mapSize,
    width: size.width,
    height: size.height,
    worldType,
    fogOfWar: room.options.fogOfWar,
    players: [
      ...room.seats.map((s, i) => ({ ...human, ...choices[i]!, name: s.nick, handicap: s.beginner })),
      ...Array.from({ length: room.options.bots }, (_, i) => ({
        ...bot,
        ...choices[room.seats.length + i]!,
        name: `Бот ${i + 1}`,
      })),
    ],
  };
}
