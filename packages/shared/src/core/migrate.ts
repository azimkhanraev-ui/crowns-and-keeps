import { LEGACY_KINGDOMS, RANDOM, resolveChoices } from '../data/civRegistry';
import { startingTechs } from '../data/techs';
import { pairBalance } from '../data/civValidate';
import { STATE_VERSION, type GameSettings, type GameState, type PlayerSetup } from './state';

/**
 * Миграция сохранений и сохранённых настроек между версиями формата.
 * v1 → v2: `kingdomId` прежних королевств → `civId` + `leaderId` (docs/CIVS.md, раздел 5).
 * v2 → v3: у игроков появились события, временные модификаторы и выравнивающий коэффициент.
 */

type Legacy = { kingdomId?: string; civId?: string; leaderId?: string };

function legacyChoice(p: Legacy): { civId: string; leaderId: string } {
  if (typeof p.civId === 'string') return { civId: p.civId, leaderId: p.leaderId ?? RANDOM };
  return LEGACY_KINGDOMS[p.kingdomId ?? ''] ?? { civId: RANDOM, leaderId: RANDOM };
}

function migratePlayerSetup(p: PlayerSetup & Legacy): PlayerSetup {
  const { kingdomId: _drop, ...rest } = p;
  void _drop;
  return { ...rest, ...legacyChoice(p) };
}

/** Настройки партии любой версии → текущие (для сохранённых в localStorage и в сохранениях) */
export function migrateSettings(raw: unknown): GameSettings {
  const s = raw as GameSettings & { players: (PlayerSetup & Legacy)[] };
  return {
    ...s,
    // До v2 партия начиналась в 1000 году — ближе всего «Средневековье»
    gameLength: s.gameLength ?? 'medieval',
    players: s.players.map(migratePlayerSetup),
  };
}

export class SaveVersionError extends Error {}

/** Загруженное сохранение любой поддерживаемой версии → текущий формат */
export function migrateState(raw: unknown): GameState {
  const st = raw as GameState & { version: number };
  if (typeof st?.version !== 'number' || st.version > STATE_VERSION || st.version < 1)
    throw new SaveVersionError('error.saveVersion');
  if (st.version === STATE_VERSION) return st;
  const v2 = st.version === 1 ? migrateV1(st) : st;
  return {
    ...v2,
    version: STATE_VERSION,
    players: v2.players.map((p) => ({
      ...p,
      pendingEvent: p.pendingEvent ?? null,
      lastEventTurn: p.lastEventTurn ?? 0,
      modifiers: p.modifiers ?? [],
      balance: p.balance ?? pairBalance(p.civId, p.leaderId, v2.settings.gameLength),
    })),
  };
}

function migrateV1(st: GameState): GameState {
  // v1 → v2
  const settings = migrateSettings(st.settings);
  const players = st.players as (GameState['players'][number] & Legacy)[];
  // У прежнего «случайного» королевства держава выбирается так же, как в новой партии
  const resolved = resolveChoices(players.map(legacyChoice), settings.seed, settings.gameLength);
  return {
    ...st,
    version: 2,
    settings,
    players: players.map((p, i) => {
      const { kingdomId: _drop, ...rest } = p;
      void _drop;
      return {
        ...rest,
        civId: resolved[i]!.civId,
        leaderId: resolved[i]!.leaderId,
        techs: rest.techs ?? startingTechs(settings.gameLength),
        handicap: rest.handicap ?? false,
      };
    }),
  };
}
