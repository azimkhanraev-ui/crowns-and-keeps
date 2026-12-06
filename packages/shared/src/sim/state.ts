import type { RngState } from '../core/rng';
import type { MatchSettings } from './settings';
import type { UnitTypeId } from './units';

export const SIM_VERSION = 1;

export type Order =
  | { kind: 'idle' }
  | { kind: 'move'; x: number; y: number; attack: boolean }
  | { kind: 'attack'; target: number }
  | { kind: 'hold' }
  | { kind: 'patrol'; ax: number; ay: number; bx: number; by: number; leg: 0 | 1 }
  | { kind: 'follow'; target: number; dx: number; dy: number };

/** Анимация юнита: рендер по ней и возрасту выбирает позу */
export const ANIM = { idle: 0, walk: 1, attack: 2, block: 3, die: 4, dodge: 5, heavy: 6, hit: 7 } as const;
export type AnimId = (typeof ANIM)[keyof typeof ANIM];

export interface Unit {
  id: number;
  owner: number;
  type: UnitTypeId;
  /** Позиция в 1/FX тайла */
  x: number;
  y: number;
  facing: number;
  hp: number;
  order: Order;
  /** Очередь приказов (Shift) */
  queue: Order[];
  /** Цель атаки (id) или 0 */
  target: number;
  /** Точка назначения (ячейка построения) */
  gx: number;
  gy: number;
  /** Тайл цели поля потока группы или −1 (тогда путь по A*) */
  flow: number;
  /** Путь A*: индексы тайлов */
  path: number[];
  /** Где юнит стоял, когда сам пошёл на врага (чтобы вернуться) */
  hx: number;
  hy: number;
  cd: number;
  /** Тик, когда попадает начатый удар (0 — нет) */
  strike: number;
  anim: AnimId;
  animAt: number;
  /** Двигался ли юнит в этом тике (для анимации ходьбы) */
  moving: boolean;
  /** Тик смерти (0 — жив) */
  dead: number;
  /** Король: состояние героя (этап M3) */
  hero?: HeroState;
}

/** Состояние короля как героя: выносливость, блок, уклонение, ручное управление */
export interface HeroState {
  stamina: number;
  /** Игрок управляет королём напрямую (F5) */
  manual: boolean;
  block: boolean;
  /** Тик, когда поднят блок (для парирования) */
  blockAt: number;
  /** До какого тика длится уклонение (неуязвимость и рывок) */
  dodgeUntil: number;
  dodgeDir: number;
  /** Последний ввод: направление движения (угол) и сила 0–255 */
  moveDir: number;
  moveMag: number;
  sprint: boolean;
  /** Номер удара в серии (комбо) и до какого тика можно продолжить серию */
  combo: number;
  comboUntil: number;
  /** Тяжёлый удар (сильнее и дольше) */
  heavy: boolean;
  /** Оглушён до тика */
  stunUntil: number;
  /** Ранен (режим «ранение»): лечится в крепости до тика */
  woundedUntil: number;
  autopilot: 'keep' | 'army' | 'lead';
  /** Король верхом; до какого тика садится или спешивается */
  mounted: boolean;
  mountUntil: number;
  /** Боевой клич действует до тика, снова доступен с тика */
  rallyUntil: number;
  rallyReady: number;
  /** Отдых у крепости снова доступен с тика */
  restReady: number;
}

export interface Projectile {
  id: number;
  owner: number;
  kind: 'arrow' | 'bolt';
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  t0: number;
  t1: number;
  /** Урон и тип стрелка — для расчёта при попадании */
  shooter: UnitTypeId;
  dmg: number;
}

export interface PlayerState {
  id: number;
  name: string;
  color: number;
  team: number;
  civId: string;
  leaderId: string;
  isHuman: boolean;
  /** Крепость (Keep): центр площадки, в тайлах */
  keepX: number;
  keepY: number;
  /** id короля */
  king: number;
  defeated: boolean;
}

export interface SimState {
  version: number;
  tick: number;
  rng: RngState;
  nextId: number;
  settings: MatchSettings;
  players: PlayerState[];
  units: Unit[];
  projectiles: Projectile[];
  /** Победившая команда (номер игрока для команды 0) или −1, пока партия идёт */
  winner: number;
}
