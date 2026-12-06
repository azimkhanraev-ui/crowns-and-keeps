import type { GameState, PlayerId, Unit } from '../core/state';
import { UNITS, type UnitDef } from '../data/units';
import { isLandPassable, landMoveCost } from './terrainRules';
import { computeVisible, getExplored } from './fog';
import { findPath } from './path';

export function unitDef(u: Unit): UnitDef {
  const d = UNITS[u.type];
  if (!d) throw new Error(`unknown unit type ${u.type}`);
  return d;
}

export function createUnit(state: GameState, owner: PlayerId, type: string, tile: number): Unit {
  const def = UNITS[type];
  if (!def) throw new Error(`unknown unit type ${type}`);
  const u: Unit = { id: state.nextId++, owner, type, tile, moves: def.moves, hp: def.hp };
  state.units.push(u);
  return u;
}

export function unitsAt(state: GameState, tile: number): Unit[] {
  return state.units.filter((u) => u.tile === tile);
}

/** Может ли юнит закончить движение на тайле (ограничение «один военный + один гражданский»). */
export function canStopAt(state: GameState, unit: Unit, tile: number): boolean {
  if (!isLandPassable(state.map, tile)) return false;
  const cat = unitDef(unit).category;
  for (const o of state.units) {
    if (o.tile !== tile || o.id === unit.id) continue;
    if (o.owner !== unit.owner) return false;
    if (unitDef(o).category === cat) return false;
  }
  return true;
}

/**
 * Путь для юнита с учётом знаний игрока: неисследованные тайлы считаются проходимыми (стоимость 1),
 * видимые чужие юниты блокируют проход.
 */
export function planPath(state: GameState, unit: Unit, to: number): number[] | null {
  const explored = getExplored(state, unit.owner);
  const visible = computeVisible(state, unit.owner);
  const foreign = new Set<number>();
  for (const o of state.units) if (o.owner !== unit.owner && visible[o.tile]) foreign.add(o.tile);
  return findPath(state.map, unit.tile, to, (i) => {
    if (!explored[i]) return 1;
    if (!isLandPassable(state.map, i)) return -1;
    if (foreign.has(i)) return -1;
    return landMoveCost(state.map, i);
  });
}
