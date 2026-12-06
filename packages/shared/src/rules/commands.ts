import type { GameState, PlayerId } from '../core/state';
import { isLandPassable, landMoveCost } from './terrainRules';
import { canStopAt, planPath } from './units';
import { updateExplored } from './fog';
import { chooseEvent } from './civEvents';

/** Все действия игроков и ботов — только через команды. */
export type Command =
  | { type: 'endTurn' }
  | { type: 'cancelEndTurn' }
  | { type: 'moveUnit'; unitId: number; to: number }
  | { type: 'chooseEvent'; option: number };

export type CommandType = Command['type'];

/** Событие для журнала/анимаций. Текст — через i18n-ключ. */
export interface GameEvent {
  key: string;
  params?: Record<string, string | number>;
  player?: PlayerId;
  tile?: number;
  unitId?: number;
  /** Пройденный путь (для анимации движения) */
  path?: number[];
}

export type CommandResult = { ok: true; events: GameEvent[] } | { ok: false; error: string };

export function fail(error: string): CommandResult {
  return { ok: false, error };
}

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}

/**
 * Применяет команду игрока к состоянию (мутирует его).
 * Вся валидация выполняется до первой мутации: при ошибке состояние не меняется.
 * Команда может прийти из сети — поля проверяются явно.
 */
export function applyCommand(state: GameState, playerId: PlayerId, cmd: Command): CommandResult {
  const player = state.players[playerId];
  if (!player) return fail('error.noSuchPlayer');
  if (!player.alive) return fail('error.playerDead');
  if (typeof cmd !== 'object' || cmd === null) return fail('error.badCommand');

  switch (cmd.type) {
    case 'endTurn':
      if (player.endedTurn) return fail('error.alreadyEnded');
      player.endedTurn = true;
      return { ok: true, events: [] };
    case 'cancelEndTurn':
      if (!player.endedTurn) return fail('error.notEnded');
      player.endedTurn = false;
      return { ok: true, events: [] };
    case 'moveUnit':
      return moveUnit(state, playerId, cmd.unitId, cmd.to);
    case 'chooseEvent':
      return chooseEvent(state, player, cmd.option);
    default: {
      const never: never = cmd;
      return fail(`error.unknownCommand:${(never as { type: string }).type}`);
    }
  }
}

function moveUnit(state: GameState, playerId: PlayerId, unitId: unknown, to: unknown): CommandResult {
  if (!isInt(unitId) || !isInt(to)) return fail('error.badCommand');
  const { width: W, height: H } = state.map;
  if (to < 0 || to >= W * H) return fail('error.badTile');
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit) return fail('error.noSuchUnit');
  if (unit.owner !== playerId) return fail('error.notYourUnit');
  if (state.players[playerId]?.endedTurn) return fail('error.alreadyEnded');
  if (unit.moves <= 0) return fail('error.noMoves');
  if (unit.tile === to) return fail('error.sameTile');
  const path = planPath(state, unit, to);
  if (!path || path.length === 0) return fail('error.noPath');

  // Симуляция прохода без мутаций: реальные препятствия (ранее скрытые) останавливают юнит.
  let moves = unit.moves;
  const walked: number[] = [];
  let stopIdx = -1;
  let stopMoves = moves;
  for (const step of path) {
    if (moves <= 0) break;
    if (!isLandPassable(state.map, step)) break;
    if (state.units.some((o) => o.tile === step && o.owner !== playerId)) break;
    moves = Math.max(0, moves - landMoveCost(state.map, step));
    walked.push(step);
    if (canStopAt(state, unit, step)) {
      stopIdx = walked.length - 1;
      stopMoves = moves;
    }
  }
  if (stopIdx < 0) return fail('error.cannotMove');
  const finalPath = walked.slice(0, stopIdx + 1);

  unit.tile = finalPath[finalPath.length - 1] as number;
  unit.moves = stopMoves;
  updateExplored(state, playerId);
  return {
    ok: true,
    events: [{ key: 'unit.moved', player: playerId, unitId: unit.id, tile: unit.tile, path: finalPath }],
  };
}

/** Все ли живые люди завершили ход. */
export function allHumansEnded(state: GameState): boolean {
  return state.players.every((p) => !p.alive || !p.isHuman || p.endedTurn);
}
