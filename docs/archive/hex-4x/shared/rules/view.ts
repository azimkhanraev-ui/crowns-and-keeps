import type { GameSettings, GameState, MapData, Player, PlayerId, Unit, Modifier } from '../core/state';
import { encodeBits } from '../core/bitset';
import { UNKNOWN, NO_RESOURCE } from '../data/terrain';
import { computeVisible, getExplored } from './fog';

/** Публичные сведения об игроке. */
export type PublicPlayer = Pick<
  Player,
  'id' | 'name' | 'civId' | 'leaderId' | 'isHuman' | 'color' | 'alive' | 'endedTurn'
>;

/** То, что видит конкретный игрок. Только это уходит клиенту по сети. */
export interface PlayerView {
  me: PlayerId;
  turn: number;
  settings: Omit<GameSettings, 'seed'>;
  map: MapData;
  /** base64-битсеты */
  explored: string;
  visible: string;
  players: PublicPlayer[];
  units: Unit[];
  /** Событие державы, ждущее вашего решения */
  pendingEvent: string | null;
  /** Ваши временные эффекты */
  modifiers: Modifier[];
}

function maskMap(map: MapData, explored: Uint8Array): MapData {
  const pick = (arr: number[], unknown: number): number[] => arr.map((v, i) => (explored[i] ? v : unknown));
  return {
    width: map.width,
    height: map.height,
    terrain: pick(map.terrain, UNKNOWN),
    relief: pick(map.relief, 0),
    feature: pick(map.feature, 0),
    river: pick(map.river, 0),
    resource: pick(map.resource, NO_RESOURCE),
    elevation: pick(map.elevation, 0),
    region: pick(map.region, -1),
  };
}

export function getPlayerView(state: GameState, playerId: PlayerId): PlayerView {
  const explored = getExplored(state, playerId);
  const visible = computeVisible(state, playerId);
  // seed не отдаём: по нему можно восстановить всю карту в обход тумана
  const { seed, ...settings } = state.settings;
  return {
    me: playerId,
    turn: state.turn,
    pendingEvent: state.players[playerId]?.pendingEvent ?? null,
    modifiers: state.players[playerId]?.modifiers ?? [],
    settings,
    map: state.settings.fogOfWar ? maskMap(state.map, explored) : state.map,
    explored: encodeBits(explored),
    visible: encodeBits(visible),
    players: state.players.map(({ id, name, civId, leaderId, isHuman, color, alive, endedTurn }) => ({
      id,
      name,
      civId,
      leaderId,
      isHuman,
      color,
      alive,
      endedTurn,
    })),
    units: state.units.filter((u) => u.owner === playerId || visible[u.tile]).map((u) => ({ ...u })),
  };
}
