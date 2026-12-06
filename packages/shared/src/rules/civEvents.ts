import { chance, createRng, nextInt } from '../core/rng';
import type { GameState, Modifier, Player } from '../core/state';
import { effectRate, type RadarAxis } from '../data/budget';
import { findCiv, findLeader } from '../data/civRegistry';
import type { CivEvent, Effect, LeaderAi } from '../data/civTypes';
import { eraOf } from '../data/techs';
import type { EventFrequency } from '../data/settings';
import { fail, type CommandResult, type GameEvent } from './commands';

/**
 * События держав (docs/CIVS.md, этап C4). У каждой державы 3–5 своих событий с равноценными вариантами.
 * Бросок идёт своим генератором (`events:` + seed + ход + игрок) и не сдвигает основной поток случайности.
 * Выбранный вариант становится модификатором на N ходов; мгновенные правила срабатывают сразу.
 */
export const EVENT_CHANCE: Record<EventFrequency, number> = {
  off: 0,
  rare: 0.02,
  normal: 0.04,
  frequent: 0.08,
};
/** Не чаще одного события у игрока за столько ходов */
export const EVENT_GAP = 8;

export function findEvent(civId: string, eventId: string): CivEvent | undefined {
  return findCiv(civId)?.events?.find((e) => e.id === eventId);
}

/** Выбор бота: вариант, эффекты которого сильнее всего совпадают с весами правителя */
const AXIS_WEIGHT: Record<RadarAxis, keyof LeaderAi> = {
  war: 'war',
  economy: 'economy',
  science: 'science',
  diplomacy: 'diplomacy',
  culture: 'expansion',
  navy: 'navy',
};
export function botEventChoice(ev: CivEvent, ai: LeaderAi | undefined): number {
  if (!ai) return 0;
  let best = 0;
  let bestScore = -Infinity;
  ev.options.forEach((o, i) => {
    const score =
      o.effects.reduce((s, e) => s + (ai[AXIS_WEIGHT[effectRate(e).axis]] as number), 0) / o.effects.length;
    if (score > bestScore) [best, bestScore] = [i, score];
  });
  return best;
}

function applyOption(state: GameState, p: Player, ev: CivEvent, option: number): GameEvent[] {
  const o = ev.options[option]!;
  const lasting: Effect[] = o.effects.filter(
    (e) => o.turns > 0 && !(e.k === 'rule' && e.id.startsWith('instant')),
  );
  if (lasting.length)
    p.modifiers.push({ source: `event:${ev.id}`, effects: lasting, until: state.turn + o.turns });
  p.pendingEvent = null;
  return [{ key: 'event.civEventChosen', params: { civ: p.civId, event: ev.id, option }, player: p.id }];
}

/** Броски событий в начале хода; боты выбирают сразу, людям событие ждёт решения. */
export function rollCivEvents(state: GameState): GameEvent[] {
  const p0 = EVENT_CHANCE[state.settings.eventFrequency] ?? 0;
  if (p0 <= 0) return [];
  const out: GameEvent[] = [];
  for (const p of state.players) {
    if (!p.alive || p.pendingEvent || state.turn - p.lastEventTurn < EVENT_GAP) continue;
    const rng = createRng(`events:${state.settings.seed}:${state.turn}:${p.id}`);
    if (!chance(rng, p0)) continue;
    const era = eraOf(p.techs, state.settings.gameLength);
    const pool = (findCiv(p.civId)?.events ?? []).filter((e) => e.eras[0] <= era && era <= e.eras[1]);
    if (pool.length === 0) continue;
    const ev = pool[nextInt(rng, pool.length)]!;
    p.lastEventTurn = state.turn;
    if (p.isHuman) {
      p.pendingEvent = ev.id;
      out.push({ key: 'event.civEvent', params: { civ: p.civId, event: ev.id }, player: p.id });
    } else {
      out.push(...applyOption(state, p, ev, botEventChoice(ev, findLeader(p.civId, p.leaderId)?.ai)));
    }
  }
  return out;
}

/** Снимает истёкшие модификаторы */
export function expireModifiers(state: GameState): void {
  for (const p of state.players) p.modifiers = p.modifiers.filter((m: Modifier) => m.until > state.turn);
}

/** Команда игрока: выбор варианта ожидающего события */
export function chooseEvent(state: GameState, p: Player, option: unknown): CommandResult {
  if (!p.pendingEvent) return fail('error.noEvent');
  const ev = findEvent(p.civId, p.pendingEvent);
  if (!ev) {
    p.pendingEvent = null;
    return fail('error.noEvent');
  }
  if (typeof option !== 'number' || !Number.isInteger(option) || option < 0 || option >= ev.options.length)
    return fail('error.badCommand');
  return { ok: true, events: applyOption(state, p, ev, option) };
}
