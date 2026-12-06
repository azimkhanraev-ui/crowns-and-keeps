import { createRng } from '../core/rng';
import { STATE_VERSION, type GameSettings, type GameState, type Player } from '../core/state';
import { MAP_SIZES, PERSONALITIES, PLAYER_COLORS, type VictoryType } from '../data/settings';
import { pick } from '../core/rng';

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
    players: [
      { name: 'Игрок', kingdomId: 'random', isHuman: true, difficulty: 'knight', personality: 'random' },
      { name: 'Бот 1', kingdomId: 'random', isHuman: false, difficulty: 'knight', personality: 'random' },
      { name: 'Бот 2', kingdomId: 'random', isHuman: false, difficulty: 'knight', personality: 'random' },
    ],
    fogOfWar: true,
    turnLimit: 0,
    victories,
    eventFrequency: 'normal',
  };
}

/** Создаёт новую партию. Результат полностью определяется settings (включая seed). */
export function createGame(settings: GameSettings): GameState {
  const rng = createRng(settings.seed);
  const players: Player[] = settings.players.map((p, i) => ({
    id: i,
    name: p.name,
    kingdomId: p.kingdomId,
    isHuman: p.isHuman,
    difficulty: p.difficulty,
    personality: p.personality === 'random' ? pick(rng, PERSONALITIES) : p.personality,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length] as number,
    alive: true,
    endedTurn: false,
  }));
  return {
    version: STATE_VERSION,
    settings: JSON.parse(JSON.stringify(settings)) as GameSettings,
    turn: 0,
    rng,
    players,
    nextId: 1,
  };
}
