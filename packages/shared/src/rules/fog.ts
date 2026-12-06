import type { GameState, PlayerId } from '../core/state';
import { decodeBits, encodeBits } from '../core/bitset';
import { tilesInRange } from '../core/hex';
import { RELIEFS } from '../data/terrain';
import { UNITS } from '../data/units';

/** Текущая видимость игрока: 1 — тайл виден сейчас. */
export function computeVisible(state: GameState, playerId: PlayerId): Uint8Array {
  const { width: W, height: H } = state.map;
  const vis = new Uint8Array(W * H);
  if (!state.settings.fogOfWar) return vis.fill(1);
  for (const u of state.units) {
    if (u.owner !== playerId) continue;
    const def = UNITS[u.type];
    if (!def) continue;
    const bonus = RELIEFS[state.map.relief[u.tile] as number]?.visionBonus ?? 0;
    for (const t of tilesInRange(u.tile, def.vision + bonus, W, H)) vis[t] = 1;
  }
  return vis;
}

export function getExplored(state: GameState, playerId: PlayerId): Uint8Array {
  const n = state.map.width * state.map.height;
  const p = state.players[playerId];
  if (!p || !state.settings.fogOfWar) return new Uint8Array(n).fill(1);
  return decodeBits(p.explored, n);
}

/** Добавляет текущую видимость к исследованным тайлам. Возвращает видимость. */
export function updateExplored(state: GameState, playerId: PlayerId): Uint8Array {
  const vis = computeVisible(state, playerId);
  const p = state.players[playerId];
  if (!p || !state.settings.fogOfWar) return vis;
  const explored = decodeBits(p.explored, vis.length);
  let changed = false;
  for (let i = 0; i < vis.length; i++) {
    if (vis[i] && !explored[i]) {
      explored[i] = 1;
      changed = true;
    }
  }
  if (changed) p.explored = encodeBits(explored);
  return vis;
}
