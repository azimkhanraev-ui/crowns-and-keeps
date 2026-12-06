import type { GameState, PlayerId } from '../core/state';

/** Все действия игроков и ботов — только через команды. */
export type Command = { type: 'endTurn' } | { type: 'cancelEndTurn' };

export type CommandType = Command['type'];

/** Событие для журнала/анимаций. Текст — через i18n-ключ. */
export interface GameEvent {
  key: string;
  params?: Record<string, string | number>;
  player?: PlayerId;
  tile?: number;
}

export type CommandResult = { ok: true; events: GameEvent[] } | { ok: false; error: string };

export function fail(error: string): CommandResult {
  return { ok: false, error };
}

/**
 * Применяет команду игрока к состоянию (мутирует его).
 * Вся валидация выполняется до первой мутации: при ошибке состояние не меняется.
 */
export function applyCommand(state: GameState, playerId: PlayerId, cmd: Command): CommandResult {
  const player = state.players[playerId];
  if (!player) return fail('error.noSuchPlayer');
  if (!player.alive) return fail('error.playerDead');

  switch (cmd.type) {
    case 'endTurn':
      if (player.endedTurn) return fail('error.alreadyEnded');
      player.endedTurn = true;
      return { ok: true, events: [] };
    case 'cancelEndTurn':
      if (!player.endedTurn) return fail('error.notEnded');
      player.endedTurn = false;
      return { ok: true, events: [] };
    default: {
      const never: never = cmd;
      return fail(`error.unknownCommand:${(never as { type: string }).type}`);
    }
  }
}

/** Все ли живые люди завершили ход. */
export function allHumansEnded(state: GameState): boolean {
  return state.players.every((p) => !p.alive || !p.isHuman || p.endedTurn);
}
