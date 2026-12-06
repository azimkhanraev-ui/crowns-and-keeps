import { signal } from '@preact/signals';
import type { Command, GameEvent, GameSettings, PlayerView } from '@ck/shared';
import { LocalEngine } from '../engine';
import { leaveOnline, onlineGame, sendNetCommand } from './online';

export const view = signal<PlayerView | null>(null);
export const lastEvents = signal<GameEvent[]>([]);
export const canUndo = signal(false);
export const busy = signal(false);
export const toast = signal<{ key: string; params?: Record<string, string | number>; id: number } | null>(
  null,
);
export const log = signal<{ turn: number; event: GameEvent }[]>([]);

let engine: LocalEngine | null = null;
let toastId = 0;

export function showToast(key: string, params?: Record<string, string | number>): void {
  const id = ++toastId;
  toast.value = { key, params, id };
  setTimeout(() => {
    if (toast.value?.id === id) toast.value = null;
  }, 3500);
}

function getEngine(): LocalEngine {
  if (!engine) engine = new LocalEngine();
  return engine;
}

async function run(
  p: Promise<{ view: PlayerView; events: GameEvent[]; canUndo: boolean }>,
): Promise<boolean> {
  busy.value = true;
  try {
    const r = await p;
    view.value = r.view;
    lastEvents.value = r.events;
    canUndo.value = r.canUndo;
    const loggable = r.events.filter((e) => !e.path);
    if (loggable.length > 0)
      log.value = [...log.value, ...loggable.map((event) => ({ turn: r.view.turn, event }))].slice(-200);
    return true;
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err));
    return false;
  } finally {
    busy.value = false;
  }
}

/** Сетевая партия: сервер прислал новый вид карты. */
export function applyRemoteState(v: PlayerView, events: GameEvent[]): void {
  if (view.value === null) log.value = [];
  const prevTurn = view.value?.turn;
  view.value = v;
  lastEvents.value = events;
  canUndo.value = false;
  busy.value = false;
  const loggable = events.filter((e) => !e.path);
  if (loggable.length > 0)
    log.value = [...log.value, ...loggable.map((event) => ({ turn: v.turn, event }))].slice(-200);
  if (prevTurn !== undefined && prevTurn !== v.turn) showToast('net.newTurn', { n: v.turn + 1 });
}

export function newGame(settings: GameSettings): Promise<boolean> {
  log.value = [];
  return run(getEngine().newGame(settings));
}

export function sendCommand(cmd: Command): Promise<boolean> {
  if (onlineGame.value) return Promise.resolve(sendNetCommand(cmd));
  return run(getEngine().command(cmd));
}

/** Конец хода. В сетевой игре повторное нажатие отменяет готовность, пока другие думают. */
export function endTurn(): Promise<boolean> {
  if (onlineGame.value) {
    const v = view.value;
    const ended = v?.players[v.me]?.endedTurn;
    return Promise.resolve(sendNetCommand({ type: ended ? 'cancelEndTurn' : 'endTurn' }));
  }
  return run(getEngine().endTurn());
}

export function undo(): Promise<boolean> {
  if (onlineGame.value) return Promise.resolve(false);
  return run(getEngine().undo());
}

const SAVE_KEY = 'ck.save.slot1';
const SAVE_META_KEY = 'ck.save.slot1.meta';

export interface SaveMeta {
  turn: number;
  savedAt: string;
  mapSize: string;
}

export async function saveToSlot(): Promise<void> {
  if (onlineGame.value) return; // сетевая партия хранится на сервере
  const r = await getEngine().save();
  if (!r.saved) return;
  localStorage.setItem(SAVE_KEY, r.saved);
  const meta: SaveMeta = {
    turn: r.view.turn,
    savedAt: new Date().toISOString(),
    mapSize: `${r.view.map.width}×${r.view.map.height}`,
  };
  localStorage.setItem(SAVE_META_KEY, JSON.stringify(meta));
  showToast('game.saved');
}

export async function exportSave(): Promise<void> {
  const r = await getEngine().save();
  if (!r.saved) return;
  const blob = new Blob([r.saved], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `crowns-turn${r.view.turn}.ckgame`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function slotMeta(): SaveMeta | null {
  const raw = localStorage.getItem(SAVE_META_KEY);
  return raw ? (JSON.parse(raw) as SaveMeta) : null;
}

export function loadFromSlot(): Promise<boolean> {
  const json = localStorage.getItem(SAVE_KEY);
  if (!json) return Promise.resolve(false);
  log.value = [];
  return run(getEngine().load(json));
}

export function loadFromJson(json: string): Promise<boolean> {
  log.value = [];
  return run(getEngine().load(json));
}

export function leaveGame(): void {
  if (onlineGame.value) leaveOnline();
  engine?.dispose();
  engine = null;
  view.value = null;
}
