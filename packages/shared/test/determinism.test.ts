import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  createGame,
  createRng,
  defaultSettings,
  hashValue,
  isLandPassable,
  nextInt,
  resolveTurn,
  tilesInRange,
} from '../src';

/** Детерминированный сценарий: каждый ход каждый юнит идёт в «случайную» точку (своя RNG сценария). */
function playScript(seed: string, turns: number): string {
  const state = createGame(defaultSettings(seed));
  const script = createRng('script');
  for (let t = 0; t < turns; t++) {
    for (const p of state.players) {
      for (const u of state.units.filter((x) => x.owner === p.id)) {
        const options = tilesInRange(u.tile, 4, state.map.width, state.map.height).filter((i) =>
          isLandPassable(state.map, i),
        );
        if (options.length > 0)
          applyCommand(state, p.id, {
            type: 'moveUnit',
            unitId: u.id,
            to: options[nextInt(script, options.length)]!,
          });
      }
      expect(applyCommand(state, p.id, { type: 'endTurn' }).ok).toBe(true);
    }
    resolveTurn(state);
  }
  return hashValue(state);
}

describe('детерминизм', () => {
  it('один seed и одни команды дают одинаковый хэш', () => {
    expect(playScript('alpha', 15)).toBe(playScript('alpha', 15));
  });

  it('разные seed дают разные состояния', () => {
    expect(playScript('alpha', 3)).not.toBe(playScript('beta', 3));
  });

  it('состояние переживает JSON-сериализацию без потерь', () => {
    const state = createGame(defaultSettings('json'));
    const copy = JSON.parse(JSON.stringify(state));
    expect(hashValue(copy)).toBe(hashValue(state));
  });
});
