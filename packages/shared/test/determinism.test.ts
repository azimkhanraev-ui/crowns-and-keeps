import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, defaultSettings, hashValue, resolveTurn, type Command } from '../src';

function playScript(seed: string, turns: number): string {
  const state = createGame(defaultSettings(seed));
  for (let t = 0; t < turns; t++) {
    for (const p of state.players) {
      const cmd: Command = { type: 'endTurn' };
      const res = applyCommand(state, p.id, cmd);
      expect(res.ok).toBe(true);
    }
    resolveTurn(state);
  }
  return hashValue(state);
}

describe('детерминизм', () => {
  it('один seed и одни команды дают одинаковый хэш', () => {
    expect(playScript('alpha', 20)).toBe(playScript('alpha', 20));
  });

  it('разные seed дают разные состояния', () => {
    expect(playScript('alpha', 5)).not.toBe(playScript('beta', 5));
  });

  it('состояние переживает JSON-сериализацию без потерь', () => {
    const state = createGame(defaultSettings('json'));
    const copy = JSON.parse(JSON.stringify(state));
    expect(hashValue(copy)).toBe(hashValue(state));
  });
});
