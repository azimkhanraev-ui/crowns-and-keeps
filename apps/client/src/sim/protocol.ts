import type { Command, GameMap, MatchSettings, PlayerState } from '@ck/shared';

/** Сообщения главного потока симуляции (Web Worker) */
export type ToWorker =
  { t: 'start'; settings: MatchSettings } | { t: 'cmd'; cmd: Command } | { t: 'pause'; on: boolean };

/** Состояние короля игрока для HUD режима от третьего лица */
export interface HeroHud {
  id: number;
  hp: number;
  maxHp: number;
  stamina: number;
  manual: boolean;
  /** Секунд до возвращения раненого короля (0 — в строю) */
  wounded: number;
  /** Своих бойцов рядом (аура лидерства) */
  near: number;
  x: number;
  y: number;
  z: number;
  facing: number;
}

/** Сообщения симуляции главному потоку */
export type FromWorker =
  | { t: 'map'; map: GameMap; players: PlayerState[]; ms: number }
  | {
      t: 'frame';
      tick: number;
      tickMs: number;
      units: Float32Array;
      projectiles: Float32Array;
      hero: HeroHud | null;
      events: { kind: string; x: number; y: number }[];
    }
  | { t: 'error'; message: string };
