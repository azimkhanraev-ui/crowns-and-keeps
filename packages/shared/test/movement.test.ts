import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  computeVisible,
  createGame,
  defaultSettings,
  getExplored,
  getPlayerView,
  hashValue,
  isLandPassable,
  neighbors,
  resolveTurn,
  tilesInRange,
  UNKNOWN,
  decodeBits,
  encodeBits,
} from '../src';

describe('битсет', () => {
  it('encode/decode туда-обратно', () => {
    const a = new Uint8Array(77);
    for (let i = 0; i < 77; i += 3) a[i] = 1;
    expect(Array.from(decodeBits(encodeBits(a), 77))).toEqual(Array.from(a));
  });
});

describe('юниты и туман', () => {
  it('у каждого игрока стартовые юниты и исследованная область', () => {
    const s = createGame(defaultSettings('units'));
    for (const p of s.players) {
      expect(s.units.filter((u) => u.owner === p.id).length).toBe(3);
      expect(getExplored(s, p.id)[p.startTile]).toBe(1);
    }
  });

  it('движение тратит очки и открывает тайлы', () => {
    const s = createGame(defaultSettings('move'));
    const scout = s.units.find((u) => u.owner === 0 && u.type === 'scout')!;
    const before = getExplored(s, 0).reduce((a, b) => a + b, 0);
    // самая дальняя проходимая цель в радиусе 3
    const target = tilesInRange(scout.tile, 3, s.map.width, s.map.height)
      .filter((t) => isLandPassable(s.map, t) && !s.units.some((u) => u.tile === t))
      .pop()!;
    const res = applyCommand(s, 0, { type: 'moveUnit', unitId: scout.id, to: target });
    expect(res.ok).toBe(true);
    expect(scout.moves).toBeLessThan(3);
    const after = getExplored(s, 0).reduce((a, b) => a + b, 0);
    expect(after).toBeGreaterThanOrEqual(before);
    resolveTurn(s);
    expect(scout.moves).toBe(3);
  });

  it('нельзя двигать чужой юнит и ошибка не меняет состояние', () => {
    const s = createGame(defaultSettings('foreign'));
    const enemy = s.units.find((u) => u.owner === 1)!;
    const h = hashValue(s);
    const res = applyCommand(s, 0, {
      type: 'moveUnit',
      unitId: enemy.id,
      to: neighbors(enemy.tile, s.map.width, s.map.height)[0]!,
    });
    expect(res.ok).toBe(false);
    expect(hashValue(s)).toBe(h);
  });

  it('мусорная команда из сети отклоняется', () => {
    const s = createGame(defaultSettings('garbage'));
    const res = applyCommand(s, 0, { type: 'moveUnit', unitId: 'x', to: 1.5 } as never);
    expect(res.ok).toBe(false);
  });

  it('вид игрока скрывает неисследованное и чужие юниты вне обзора', () => {
    const s = createGame({ ...defaultSettings('view'), width: 48, height: 48, mapSize: 'medium' });
    const view = getPlayerView(s, 0);
    const explored = getExplored(s, 0);
    const vis = computeVisible(s, 0);
    for (let i = 0; i < explored.length; i++) if (!explored[i]) expect(view.map.terrain[i]).toBe(UNKNOWN);
    for (const u of view.units) expect(u.owner === 0 || vis[u.tile] === 1).toBe(true);
    expect('seed' in view.settings).toBe(false);
  });
});
