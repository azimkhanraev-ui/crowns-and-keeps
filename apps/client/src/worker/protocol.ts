import type { Command, GameEvent, GameSettings, PlayerView } from '@ck/shared';

export type WorkerRequest =
  | { id: number; kind: 'new'; settings: GameSettings }
  | { id: number; kind: 'load'; json: string }
  | { id: number; kind: 'command'; cmd: Command }
  | { id: number; kind: 'endTurn' }
  | { id: number; kind: 'undo' }
  | { id: number; kind: 'save' };

export type WorkerResponse =
  | { id: number; ok: true; view: PlayerView; events: GameEvent[]; canUndo: boolean; saved?: string }
  | { id: number; ok: false; error: string };
