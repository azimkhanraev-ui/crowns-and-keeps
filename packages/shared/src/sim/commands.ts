/**
 * Команды игроков — единственный способ влиять на симуляцию. Команда применяется в начале
 * тика; в lockstep её номер тика назначается с задержкой ввода.
 */
export type Command =
  | { type: 'move'; units: number[]; x: number; y: number; queue?: boolean; attack?: boolean }
  | { type: 'attack'; units: number[]; target: number; queue?: boolean }
  | { type: 'stop'; units: number[] }
  | { type: 'hold'; units: number[] }
  | { type: 'patrol'; units: number[]; x: number; y: number }
  | { type: 'retreat'; units: number[] }
  | { type: 'follow'; units: number[]; target: number }
  /** Взять короля под прямой контроль (F5) или вернуть автопилоту */
  | { type: 'kingControl'; manual: boolean }
  /** Режим автопилота короля */
  | { type: 'kingAutopilot'; mode: 'keep' | 'army' | 'lead' }
  /** Действия короля: сесть на коня / спешиться, боевой клич, отдых у крепости */
  | { type: 'kingAction'; action: KingAction }
  /** Ввод короля за тик (см. KingInput) */
  | { type: 'king'; input: KingInput };

/**
 * Ввод короля в режиме от третьего лица. Передаётся каждый тик, пока игрок управляет королём.
 * Направления — в делениях круга (ANGLES) в координатах мира, сила — 0–255.
 */
export const KING_ACTIONS = ['mount', 'rally', 'rest'] as const;
export type KingAction = (typeof KING_ACTIONS)[number];

export interface KingInput {
  moveDir: number;
  moveMag: number;
  /** Куда смотрит король (поворот камеры) */
  facing: number;
  sprint: boolean;
  /** Начать удар: лёгкий или сильный */
  attack: 0 | 1 | 2;
  block: boolean;
  dodge: boolean;
}

export interface TimedCommand {
  tick: number;
  player: number;
  cmd: Command;
}

const isIds = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length <= 2000 && v.every((x) => Number.isInteger(x) && x > 0);
const isInt = (v: unknown, lo: number, hi: number) =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** Проверка формы команды (сервер и симуляция не доверяют клиенту) */
export function isCommand(v: unknown): v is Command {
  if (!v || typeof v !== 'object') return false;
  const c = v as Record<string, unknown>;
  switch (c.type) {
    case 'move':
    case 'patrol':
      return isIds(c.units) && isInt(c.x, 0, 1 << 20) && isInt(c.y, 0, 1 << 20);
    case 'attack':
    case 'follow':
      return isIds(c.units) && isInt(c.target, 1, 2 ** 31);
    case 'stop':
    case 'hold':
    case 'retreat':
      return isIds(c.units);
    case 'kingControl':
      return typeof c.manual === 'boolean';
    case 'kingAction':
      return (KING_ACTIONS as readonly unknown[]).includes(c.action);
    case 'kingAutopilot':
      return c.mode === 'keep' || c.mode === 'army' || c.mode === 'lead';
    case 'king': {
      const i = c.input as Record<string, unknown> | undefined;
      return (
        !!i &&
        isInt(i.moveDir, 0, 4095) &&
        isInt(i.moveMag, 0, 255) &&
        isInt(i.facing, 0, 4095) &&
        typeof i.sprint === 'boolean' &&
        (i.attack === 0 || i.attack === 1 || i.attack === 2) &&
        typeof i.block === 'boolean' &&
        typeof i.dodge === 'boolean'
      );
    }
    default:
      return false;
  }
}
