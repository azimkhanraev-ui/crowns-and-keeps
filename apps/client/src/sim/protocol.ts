import type { GameMap, MatchSettings } from '@ck/shared';

/** Сообщения главного потока симуляции (Web Worker) */
export type ToWorker = { t: 'start'; settings: MatchSettings } | { t: 'pause'; on: boolean };

/** Сообщения симуляции главному потоку */
export type FromWorker = { t: 'map'; map: GameMap; ms: number } | { t: 'error'; message: string };
