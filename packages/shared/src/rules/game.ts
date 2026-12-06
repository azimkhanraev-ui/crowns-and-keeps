import { pairBalance } from '../data/civValidate';
import { createRng, pick } from '../core/rng';
import { STATE_VERSION, type GameSettings, type GameState, type Player } from '../core/state';
import { emptyBits } from '../core/bitset';
import { neighbors } from '../core/hex';
import {
  BOT_LIMITS,
  CUSTOM_MAP_LIMITS,
  HEAVY_GAME_THRESHOLD,
  MAP_SIZES,
  PERSONALITIES,
  PLAYER_COLORS,
  type VictoryType,
} from '../data/settings';
import { startUnitsFor } from '../data/units';
import { startingTechs } from '../data/techs';
import { GAME_LENGTHS } from '../data/eras';
import { RANDOM, findCiv, findLeader, resolveChoices } from '../data/civRegistry';
import { generateMap } from '../map/mapgen';
import { createUnit, canStopAt } from './units';
import { updateExplored } from './fog';

export function defaultSettings(seed = 'crowns'): GameSettings {
  const size = MAP_SIZES.small;
  const victories: Record<VictoryType, boolean> = {
    conquest: true,
    domination: true,
    culture: true,
    science: true,
    diplomacy: true,
    score: true,
  };
  return {
    seed,
    mapSize: 'small',
    width: size.width,
    height: size.height,
    worldType: 'continents',
    seaLevel: 50,
    forests: 50,
    mountains: 50,
    gameLength: 'world',
    players: [
      {
        name: 'Игрок',
        civId: 'random',
        leaderId: 'random',
        isHuman: true,
        difficulty: 'knight',
        personality: 'random',
      },
      {
        name: 'Бот 1',
        civId: 'random',
        leaderId: 'random',
        isHuman: false,
        difficulty: 'knight',
        personality: 'random',
      },
      {
        name: 'Бот 2',
        civId: 'random',
        leaderId: 'random',
        isHuman: false,
        difficulty: 'knight',
        personality: 'random',
      },
    ],
    fogOfWar: true,
    turnLimit: 0,
    victories,
    eventFrequency: 'normal',
  };
}

/** Проверка настроек партии. Возвращает список i18n-ключей ошибок. */
export function validateSettings(s: GameSettings): string[] {
  const errors: string[] = [];
  const inRange = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!inRange(s.width, CUSTOM_MAP_LIMITS.min, CUSTOM_MAP_LIMITS.max)) errors.push('error.mapWidth');
  if (!inRange(s.height, CUSTOM_MAP_LIMITS.min, CUSTOM_MAP_LIMITS.max)) errors.push('error.mapHeight');
  for (const v of [s.seaLevel, s.forests, s.mountains]) if (!inRange(v, 0, 100)) errors.push('error.slider');
  const bots = s.players.filter((p) => !p.isHuman).length;
  if (s.players.length < 2) errors.push('error.tooFewPlayers');
  if (bots > BOT_LIMITS.max) errors.push('error.tooManyBots');
  if (!s.players.some((p) => p.isHuman)) errors.push('error.noHuman');
  if (!inRange(s.turnLimit, 0, 2000)) errors.push('error.turnLimit');
  if (!(s.gameLength in GAME_LENGTHS)) errors.push('error.gameLength');
  for (const p of s.players)
    if (p.civId !== RANDOM && !findCiv(p.civId)) errors.push('error.unknownCiv');
    else if (p.civId !== RANDOM && p.leaderId !== RANDOM && !findLeader(p.civId, p.leaderId))
      errors.push('error.unknownCiv');
  return errors;
}

/** «Огромная карта + много ботов» — предупредить о нагрузке. */
export function isHeavyGame(s: GameSettings): boolean {
  return s.width * s.height * s.players.length > HEAVY_GAME_THRESHOLD;
}

/** Создаёт новую партию. Результат полностью определяется settings (включая seed). */
export function createGame(settings: GameSettings): GameState {
  const errors = validateSettings(settings);
  if (errors.length > 0) throw new Error(errors[0]);
  const rng = createRng(settings.seed);
  const { map, starts } = generateMap(settings, rng);
  const n = map.width * map.height;
  const choices = resolveChoices(settings.players, settings.seed, settings.gameLength);
  const players: Player[] = settings.players.map((p, i) => ({
    id: i,
    name: p.name,
    civId: choices[i]!.civId,
    leaderId: choices[i]!.leaderId,
    isHuman: p.isHuman,
    difficulty: p.difficulty,
    handicap: p.handicap ?? false,
    personality: p.personality === 'random' ? pick(rng, PERSONALITIES) : p.personality,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length] as number,
    alive: true,
    endedTurn: false,
    startTile: starts[i] as number,
    explored: emptyBits(n),
    techs: startingTechs(settings.gameLength),
    pendingEvent: null,
    lastEventTurn: 0,
    modifiers: [],
    balance: pairBalance(choices[i]!.civId, choices[i]!.leaderId, settings.gameLength),
  }));
  const state: GameState = {
    version: STATE_VERSION,
    settings: JSON.parse(JSON.stringify(settings)) as GameSettings,
    turn: 0,
    rng,
    players,
    map,
    units: [],
    nextId: 1,
  };
  for (const p of players) {
    // Гандикап новичка: пока экономики нет — лишний разведчик; с экономикой добавится +10% ресурсов (CIVS.md, V11)
    const units = [...startUnitsFor(settings.gameLength), ...(p.handicap ? (['scout'] as const) : [])];
    for (const type of units) {
      const probe = { id: -1, owner: p.id, type, tile: p.startTile, moves: 0, hp: 0 };
      const spot = [p.startTile, ...neighbors(p.startTile, map.width, map.height)].find((t) =>
        canStopAt(state, { ...probe, tile: t }, t),
      );
      if (spot !== undefined) createUnit(state, p.id, type, spot);
    }
    updateExplored(state, p.id);
  }
  return state;
}
