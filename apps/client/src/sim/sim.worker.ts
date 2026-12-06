/// <reference lib="webworker" />
import { generateMap } from '@ck/shared';
import type { FromWorker, ToWorker } from './protocol';

/** Симуляция партии в отдельном потоке (DESIGN.md D5) */
const post = (m: FromWorker, transfer: Transferable[] = []) =>
  (self as DedicatedWorkerGlobalScope).postMessage(m, transfer);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  try {
    if (msg.t === 'start') {
      const t0 = performance.now();
      const s = msg.settings;
      const map = generateMap({ seed: s.seed, size: s.mapSize, type: s.mapType, players: s.players.length });
      post({ t: 'map', map, ms: performance.now() - t0 });
    }
  } catch (err) {
    post({ t: 'error', message: String(err) });
  }
};
