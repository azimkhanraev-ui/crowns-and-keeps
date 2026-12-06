import type { Command, GameSettings } from '@ck/shared';
import type { WorkerRequest, WorkerResponse } from './worker/protocol';

type Ok = Extract<WorkerResponse, { ok: true }>;
type Req = WorkerRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

/** Обёртка над Web Worker с движком: запрос → Promise с ответом. */
export class LocalEngine {
  private worker = new Worker(new URL('./worker/engine.worker.ts', import.meta.url), { type: 'module' });
  private nextId = 1;
  private pending = new Map<number, (r: WorkerResponse) => void>();

  constructor() {
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const cb = this.pending.get(e.data.id);
      if (cb) {
        this.pending.delete(e.data.id);
        cb(e.data);
      }
    };
  }

  private request(req: Req): Promise<Ok> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, (r) => (r.ok ? resolve(r) : reject(new Error(r.error))));
      this.worker.postMessage({ ...req, id } as WorkerRequest);
    });
  }

  newGame(settings: GameSettings) {
    return this.request({ kind: 'new', settings });
  }
  load(json: string) {
    return this.request({ kind: 'load', json });
  }
  save() {
    return this.request({ kind: 'save' });
  }
  command(cmd: Command) {
    return this.request({ kind: 'command', cmd });
  }
  endTurn() {
    return this.request({ kind: 'endTurn' });
  }
  undo() {
    return this.request({ kind: 'undo' });
  }
  dispose() {
    this.worker.terminate();
  }
}
