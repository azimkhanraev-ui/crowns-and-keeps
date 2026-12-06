import type { GameState } from '../core/state';
import type { GameEvent } from './commands';
import { seasonOf, yearOf } from '../data/calendar';

/** Завершает ход для всех: экономика, рост, события, смена сезона. */
export function resolveTurn(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  state.turn += 1;
  for (const p of state.players) p.endedTurn = false;
  if (seasonOf(state.turn) === 'spring') {
    events.push({ key: 'event.newYear', params: { year: yearOf(state.turn) } });
  }
  return events;
}
