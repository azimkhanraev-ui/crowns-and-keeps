/**
 * Навигация: поля потока для групп, A* для одиночек, пространственная хэш-сетка.
 * Стоимости — из buildCosts (0 — непроходимо). Шаг по прямой стоит cost, по диагонали — cost·1.4.
 * Диагональ запрещена, если любой из двух ортогональных соседей непроходим (без срезания углов).
 */
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
export const UNREACHED = 0x7fffffff;

/** Поле потока: расстояние от каждого тайла до цели */
export interface FlowField {
  goal: number;
  dist: Int32Array;
}

/**
 * Дейкстра от цели по всем тайлам (корзины по стоимости — алгоритм Дейкстры с «ведрами»).
 * Если цель непроходима, поле строится от ближайшего проходимого тайла.
 */
export function buildFlowField(costs: Uint8Array, size: number, goal: number): FlowField {
  const n = size * size;
  const dist = new Int32Array(n).fill(UNREACHED);
  // Кольцевой буфер корзин: максимальный шаг 255·1.4 < 512
  const B = 512;
  const buckets: number[][] = Array.from({ length: B }, () => []);
  let pending = 0;
  dist[goal] = 0;
  buckets[0]!.push(goal);
  pending++;
  for (let d = 0; pending > 0; d++) {
    const bucket = buckets[d % B]!;
    while (bucket.length) {
      const i = bucket.pop()!;
      pending--;
      if (dist[i] !== d) continue;
      const x = i % size;
      const y = (i / size) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k]!;
        const ny = y + DY[k]!;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const j = ny * size + nx;
        const c = costs[j]!;
        if (!c) continue;
        if (k >= 4 && (!costs[y * size + nx] || !costs[ny * size + x])) continue;
        const nd = d + (k >= 4 ? ((c * 14 + 5) / 10) | 0 : c);
        if (nd < dist[j]!) {
          dist[j] = nd;
          buckets[nd % B]!.push(j);
          pending++;
        }
      }
    }
  }
  return { goal, dist };
}

/** Следующий тайл по полю из тайла i (−1 — цель достигнута или пути нет) */
export function flowNext(f: FlowField, costs: Uint8Array, size: number, i: number): number {
  const here = f.dist[i]!;
  if (here === 0) return -1;
  const x = i % size;
  const y = (i / size) | 0;
  let best = -1;
  let bestD = here === UNREACHED ? UNREACHED : here;
  for (let k = 0; k < 8; k++) {
    const nx = x + DX[k]!;
    const ny = y + DY[k]!;
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
    const j = ny * size + nx;
    if (k >= 4 && (!costs[y * size + nx] || !costs[ny * size + x])) continue;
    const d = f.dist[j]!;
    if (d < bestD) {
      bestD = d;
      best = j;
    }
  }
  return best;
}

/** Ближайший проходимый тайл к i (поиск по расширяющимся квадратам) */
export function nearestPassable(costs: Uint8Array, size: number, i: number, maxR = 12): number {
  if (costs[i]) return i;
  const x = i % size;
  const y = (i / size) | 0;
  for (let r = 1; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const j = ny * size + nx;
        if (costs[j]) return j;
      }
  return -1;
}

/** A* по тайлам с октильной эвристикой; путь без стартового тайла, [] — пути нет */
export function astar(costs: Uint8Array, size: number, from: number, to: number, limit = 40000): number[] {
  if (from === to) return [];
  if (!costs[to]) return [];
  const g = new Map<number, number>();
  const prev = new Map<number, number>();
  const closed = new Set<number>();
  // Двоичная куча по f, при равенстве — по индексу (детерминированно)
  const heap: number[] = [];
  const fOf = new Map<number, number>();
  const less = (a: number, b: number) => fOf.get(a)! < fOf.get(b)! || (fOf.get(a) === fOf.get(b) && a < b);
  const push = (i: number) => {
    heap.push(i);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (!less(heap[k]!, heap[p]!)) break;
      [heap[k], heap[p]] = [heap[p]!, heap[k]!];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && less(heap[l]!, heap[m]!)) m = l;
        if (r < heap.length && less(heap[r]!, heap[m]!)) m = r;
        if (m === k) break;
        [heap[k], heap[m]] = [heap[m]!, heap[k]!];
        k = m;
      }
    }
    return top;
  };
  const tx = to % size;
  const ty = (to / size) | 0;
  const h = (i: number) => {
    const dx = Math.abs((i % size) - tx);
    const dy = Math.abs(((i / size) | 0) - ty);
    return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy);
  };
  g.set(from, 0);
  fOf.set(from, h(from));
  push(from);
  let steps = 0;
  while (heap.length && steps++ < limit) {
    const i = pop();
    if (i === to) {
      const path: number[] = [];
      for (let c = to; c !== from; c = prev.get(c)!) path.push(c);
      return path.reverse();
    }
    if (closed.has(i)) continue;
    closed.add(i);
    const x = i % size;
    const y = (i / size) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k]!;
      const ny = y + DY[k]!;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const j = ny * size + nx;
      const c = costs[j]!;
      if (!c || closed.has(j)) continue;
      if (k >= 4 && (!costs[y * size + nx] || !costs[ny * size + x])) continue;
      const ng = g.get(i)! + (k >= 4 ? ((c * 14 + 5) / 10) | 0 : c);
      if (ng < (g.get(j) ?? Infinity)) {
        g.set(j, ng);
        prev.set(j, i);
        fOf.set(j, ng + h(j));
        push(j);
      }
    }
  }
  return [];
}

/** Прямая видимость по тайлам: все тайлы на отрезке проходимы (для сглаживания пути) */
export function walkable(
  costs: Uint8Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  // Координаты в FX; шаг — треть тайла
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(Math.abs(dx), Math.abs(dy));
  const steps = Math.max(1, Math.ceil(len / 85));
  for (let s = 0; s <= steps; s++) {
    const x = (x0 + Math.trunc((dx * s) / steps)) >> 8;
    const y = (y0 + Math.trunc((dy * s) / steps)) >> 8;
    if (x < 0 || y < 0 || x >= size || y >= size || !costs[y * size + x]) return false;
  }
  return true;
}

/** Пространственная хэш-сетка: ячейка — 2 тайла; хранит индексы юнитов в массиве */
export class SpatialHash {
  readonly cell = 512;
  private cols: number;
  private heads: Int32Array;
  private next: Int32Array = new Int32Array(0);

  constructor(size: number) {
    this.cols = Math.ceil((size * 256) / this.cell) + 1;
    this.heads = new Int32Array(this.cols * this.cols);
  }

  rebuild(xs: ArrayLike<number>, ys: ArrayLike<number>, alive: ArrayLike<number>, n: number) {
    this.heads.fill(-1);
    if (this.next.length < n) this.next = new Int32Array(n * 2);
    // В обратном порядке, чтобы обход ячейки шёл по возрастанию индекса (детерминированно)
    for (let i = n - 1; i >= 0; i--) {
      if (!alive[i]) continue;
      const c = this.key(xs[i]!, ys[i]!);
      this.next[i] = this.heads[c]!;
      this.heads[c] = i;
    }
  }

  private key(x: number, y: number) {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.trunc(x / this.cell)));
    const cy = Math.max(0, Math.min(this.cols - 1, Math.trunc(y / this.cell)));
    return cy * this.cols + cx;
  }

  /** Вызывает fn для каждого индекса в ячейках, пересекающих квадрат радиуса r */
  query(x: number, y: number, r: number, fn: (i: number) => void) {
    const x0 = Math.max(0, Math.trunc((x - r) / this.cell));
    const x1 = Math.min(this.cols - 1, Math.trunc((x + r) / this.cell));
    const y0 = Math.max(0, Math.trunc((y - r) / this.cell));
    const y1 = Math.min(this.cols - 1, Math.trunc((y + r) / this.cell));
    for (let cy = y0; cy <= y1; cy++)
      for (let cx = x0; cx <= x1; cx++)
        for (let i = this.heads[cy * this.cols + cx]!; i >= 0; i = this.next[i]!) fn(i);
  }
}
