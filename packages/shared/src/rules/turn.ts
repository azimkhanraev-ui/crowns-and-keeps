import type { GameState } from '../core/state';
import type { GameEvent } from './commands';
import { seasonOf, yearOf } from '../data/calendar';
import { UNITS } from '../data/units';
import { updateExplored } from './fog';
import { expireModifiers, rollCivEvents } from './civEvents';

/** Завершает ход для всех: экономика, рост, события, смена сезона. */
export function resolveTurn(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  state.turn += 1;
  for (const u of state.units) u.moves = UNITS[u.type]?.moves ?? 0;
  for (const p of state.players) {
    p.endedTurn = false;
    if (p.alive) updateExplored(state, p.id);
  }
  expireModifiers(state);
  if (seasonOf(state.turn) === 'spring') {
    const year = yearOf(state.turn, state.settings.gameLength);
    events.push(
      year < 0
        ? { key: 'event.newYearBc', params: { year: -year } }
        : { key: 'event.newYear', params: { year } },
    );
  }
  events.push(...rollCivEvents(state));
  return events;
}
