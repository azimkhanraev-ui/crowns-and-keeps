import { leaderInLength, modeArea } from '../data/budget';
import { pickReport } from '../data/civValidate';
import { CIVS, findCiv, resolveChoices, type CivChoice } from '../data/civRegistry';
import { createRng, pick } from '../core/rng';
import type { GameLength } from '../data/eras';

/**
 * Выбор держав в лобби (docs/CIVS.md, раздел 7). Чистая логика без сети: её выполняет
 * хозяин партии — выделенный сервер или игра хоста, — клиенты лишь присылают запросы.
 *
 * Режимы:
 * - free — каждый выбирает когда угодно и фиксирует выбор;
 * - random — каждому случайная пара, повторы возможны;
 * - randomUnique — случайно, без повторов держав;
 * - draft — по очереди: сначала баны (по кругу), затем выбор (по одному, в порядке мест).
 * Баны возможны и в режиме free (по кругу, до начала выбора).
 */
export type PickMode = 'free' | 'random' | 'randomUnique' | 'draft';
export const PICK_MODES: readonly PickMode[] = ['free', 'random', 'randomUnique', 'draft'];
export const MAX_BANS = 3;

export interface PickRules {
  gameLength: GameLength;
  pickMode: PickMode;
  /** Сколько держав запрещает каждый игрок */
  bans: number;
  /** Выбор других скрыт, пока все не зафиксируют */
  blind: boolean;
  /** Можно ли двум игрокам взять одну державу */
  duplicates: boolean;
}

export interface PickState {
  phase: 'ban' | 'pick' | 'done';
  /** Номер места, чей сейчас ход (баны и драфт); −1 — ходят все одновременно */
  turn: number;
  /** Сколько банов уже сделано всего */
  banCount: number;
  bans: string[];
  picks: (CivChoice | null)[];
}

/** Что видит конкретное место */
export interface PickView {
  phase: PickState['phase'];
  turn: number;
  bans: string[];
  /** Для каждого места: выбор (если виден этому зрителю) и зафиксирован ли он */
  seats: { choice: CivChoice | null; locked: boolean }[];
}

export function needsPicks(r: PickRules): boolean {
  return r.pickMode === 'free' || r.pickMode === 'draft';
}

export function initPicks(r: PickRules, seats: number): PickState {
  const picks = Array.from({ length: seats }, () => null);
  if (!needsPicks(r)) return { phase: 'done', turn: -1, banCount: 0, bans: [], picks };
  if (r.bans > 0 && seats > 0) return { phase: 'ban', turn: 0, banCount: 0, bans: [], picks };
  return { phase: 'pick', turn: r.pickMode === 'draft' ? 0 : -1, banCount: 0, bans: [], picks };
}

const civAvailable = (r: PickRules, civId: string) =>
  findCiv(civId)?.leaders.some((l) => leaderInLength(l.peak, r.gameLength)) ?? false;

export function applyBan(s: PickState, r: PickRules, seat: number, civId: string): string | null {
  if (s.phase !== 'ban') return 'net.notBanPhase';
  if (s.turn !== seat) return 'net.notYourTurn';
  if (!findCiv(civId)) return 'error.unknownCiv';
  if (s.bans.includes(civId)) return 'net.civBanned';
  s.bans.push(civId);
  s.banCount++;
  const seats = s.picks.length;
  if (s.banCount >= r.bans * seats) {
    s.phase = 'pick';
    s.turn = r.pickMode === 'draft' ? 0 : -1;
  } else s.turn = s.banCount % seats;
  return null;
}

export function applyPick(
  s: PickState,
  r: PickRules,
  seat: number,
  civId: string,
  leaderId: string,
): string | null {
  if (s.phase !== 'pick') return 'net.notPickPhase';
  if (seat < 0 || seat >= s.picks.length) return 'net.noRoom';
  if (r.pickMode === 'draft' && s.turn !== seat) return 'net.notYourTurn';
  if (s.picks[seat]) return 'net.alreadyPicked';
  const civ = findCiv(civId);
  const leader = civ?.leaders.find((l) => l.id === leaderId);
  if (!civ || !leader) return 'error.unknownCiv';
  if (!leaderInLength(leader.peak, r.gameLength)) return 'net.leaderOutOfRange';
  if (s.bans.includes(civId)) return 'net.civBanned';
  if (!r.duplicates && s.picks.some((p) => p?.civId === civId)) return 'net.civTaken';
  s.picks[seat] = { civId, leaderId };
  if (s.picks.every(Boolean)) {
    s.phase = 'done';
    s.turn = -1;
  } else if (r.pickMode === 'draft') s.turn = s.picks.findIndex((p) => !p);
  return null;
}

/** Не осталось ли места без доступной державы (баны съели всё) — тогда игроку можно только случайное */
export function availableCivs(s: PickState, r: PickRules): string[] {
  return CIVS.map((c) => c.id).filter(
    (id) =>
      civAvailable(r, id) && !s.bans.includes(id) && (r.duplicates || !s.picks.some((p) => p?.civId === id)),
  );
}

export function viewPicks(s: PickState, r: PickRules, viewer: number): PickView {
  const reveal = !r.blind || s.phase === 'done';
  return {
    phase: s.phase,
    turn: s.turn,
    bans: s.bans,
    seats: s.picks.map((p, i) => ({ choice: p && (reveal || i === viewer) ? p : null, locked: !!p })),
  };
}

/**
 * Итоговые пары для партии: люди (по местам), затем боты. В режимах выбора у людей — их выбор;
 * random — независимый случайный выбор каждому (повторы возможны); иначе — без повторов, пока хватает держав.
 */
export function finalChoices(s: PickState, r: PickRules, bots: number, seed: string): CivChoice[] {
  const humans: CivChoice[] = s.picks.map((p) => p ?? { civId: 'random', leaderId: 'random' });
  const all = [...humans, ...Array.from({ length: bots }, () => ({ civId: 'random', leaderId: 'random' }))];
  if (r.pickMode === 'random') {
    const rng = createRng('civs:' + seed);
    const pool = CIVS.flatMap((civ) =>
      civ.leaders
        .filter((l) => leaderInLength(l.peak, r.gameLength))
        .map((l) => ({ civId: civ.id, leaderId: l.id })),
    );
    return all.map(() => pick(rng, pool));
  }
  // Забаненные державы не достаются и случайным игрокам и ботам
  return resolveChoices(all, seed, r.gameLength, s.bans);
}

export function isPickRules(v: Record<string, unknown>): boolean {
  return (
    typeof v.gameLength === 'string' &&
    ['medieval', 'antiquity', 'world'].includes(v.gameLength) &&
    typeof v.pickMode === 'string' &&
    (PICK_MODES as readonly string[]).includes(v.pickMode) &&
    typeof v.bans === 'number' &&
    Number.isInteger(v.bans) &&
    v.bans >= 0 &&
    v.bans <= MAX_BANS &&
    typeof v.blind === 'boolean' &&
    typeof v.duplicates === 'boolean'
  );
}

/**
 * Предупреждение о балансе в лобби: насколько различается сила выбранных пар в эпохах этой партии.
 * Каждая пара в пределах ±10% от нормы, но двое на противоположных краях могут разойтись до 20%.
 * Возвращает разброс в процентах от нормы (0 — все равны).
 */
export function pickSpread(choices: readonly CivChoice[], length: GameLength): number {
  const areas: number[] = [];
  let norm = 1;
  for (const c of choices) {
    const civ = findCiv(c.civId);
    const leader = civ?.leaders.find((l) => l.id === c.leaderId);
    if (!civ || !leader) continue;
    const m = modeArea(pickReport({ civ, leader }).curve, length);
    areas.push(m.area);
    norm = m.norm;
  }
  if (areas.length < 2) return 0;
  return Math.round(((Math.max(...areas) - Math.min(...areas)) / norm) * 100);
}
/** Разброс, после которого лобби показывает предупреждение */
export const PICK_SPREAD_WARN = 10;
