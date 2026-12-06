/// <reference lib="webworker" />
import {
  applyCommand,
  createGame,
  getPlayerView,
  resolveTurn,
  migrateState,
  type GameEvent,
  type GameState,
} from '@ck/shared';
import type { WorkerRequest, WorkerResponse } from './protocol';

/** Одиночная игра: вся логика и ИИ живут здесь, UI получает только вид игрока. */
let state: GameState | null = null;
const HUMAN = 0;
/** Снапшоты для отмены внутри текущего хода. */
let undoStack: GameState[] = [];
const UNDO_LIMIT = 50;

function reply(msg: WorkerResponse): void {
  (self as unknown as Worker).postMessage(msg);
}

function ok(id: number, events: GameEvent[], saved?: string): void {
  if (!state) return reply({ id, ok: false, error: 'error.noGame' });
  reply({ id, ok: true, view: getPlayerView(state, HUMAN), events, canUndo: undoStack.length > 0, saved });
}

function handle(req: WorkerRequest): void {
  switch (req.kind) {
    case 'new':
      state = createGame(req.settings);
      undoStack = [];
      return ok(req.id, []);
    case 'load': {
      let loaded: GameState;
      try {
        loaded = migrateState(JSON.parse(req.json));
      } catch {
        return reply({ id: req.id, ok: false, error: 'error.saveVersion' });
      }
      state = loaded;
      undoStack = [];
      return ok(req.id, []);
    }
    case 'save':
      if (!state) return reply({ id: req.id, ok: false, error: 'error.noGame' });
      return ok(req.id, [], JSON.stringify(state));
    case 'command': {
      if (!state) return reply({ id: req.id, ok: false, error: 'error.noGame' });
      const snapshot = structuredClone(state);
      const res = applyCommand(state, HUMAN, req.cmd);
      if (!res.ok) return reply({ id: req.id, ok: false, error: res.error });
      undoStack.push(snapshot);
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
      return ok(req.id, res.events);
    }
    case 'undo': {
      const prev = undoStack.pop();
      if (!prev) return reply({ id: req.id, ok: false, error: 'error.nothingToUndo' });
      state = prev;
      return ok(req.id, []);
    }
    case 'endTurn': {
      if (!state) return reply({ id: req.id, ok: false, error: 'error.noGame' });
      const s = state;
      const events: GameEvent[] = [];
      for (const p of s.players) {
        if (!p.alive || p.endedTurn) continue;
        const res = applyCommand(s, p.id, { type: 'endTurn' });
        if (res.ok) events.push(...res.events);
      }
      events.push(...resolveTurn(s));
      undoStack = [];
      return ok(req.id, events);
    }
  }
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  try {
    handle(e.data);
  } catch (err) {
    reply({ id: e.data.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
