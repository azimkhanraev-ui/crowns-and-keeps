import type { MapData } from '../core/state';
import { indexDistance, neighbors } from '../core/hex';

/** Минимальная двоичная куча по приоритету. */
class MinHeap {
  private items: number[] = [];
  private prio: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, p: number): void {
    this.items.push(item);
    this.prio.push(p);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((this.prio[parent] as number) <= p) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.items[0] as number;
    const lastItem = this.items.pop() as number;
    const lastPrio = this.prio.pop() as number;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.prio[0] = lastPrio;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && (this.prio[l] as number) < (this.prio[m] as number)) m = l;
        if (r < this.items.length && (this.prio[r] as number) < (this.prio[m] as number)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    const ti = this.items[a] as number;
    this.items[a] = this.items[b] as number;
    this.items[b] = ti;
    const tp = this.prio[a] as number;
    this.prio[a] = this.prio[b] as number;
    this.prio[b] = tp;
  }
}

/**
 * A* по гекс-карте. costOf(i) — стоимость входа на тайл или -1, если проход запрещён.
 * Возвращает путь без стартового тайла или null.
 */
export function findPath(
  map: MapData,
  from: number,
  to: number,
  costOf: (i: number) => number,
  maxNodes = 20000,
): number[] | null {
  if (from === to) return [];
  if (costOf(to) < 0) return null;
  const W = map.width;
  const H = map.height;
  const g = new Map<number, number>([[from, 0]]);
  const came = new Map<number, number>();
  const open = new MinHeap();
  open.push(from, indexDistance(from, to, W));
  let expanded = 0;
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === to) {
      const path: number[] = [];
      let c = to;
      while (c !== from) {
        path.push(c);
        c = came.get(c) as number;
      }
      return path.reverse();
    }
    if (++expanded > maxNodes) return null;
    const gc = g.get(cur) as number;
    for (const nb of neighbors(cur, W, H)) {
      const cost = costOf(nb);
      if (cost < 0) continue;
      const ng = gc + cost;
      const old = g.get(nb);
      if (old === undefined || ng < old) {
        g.set(nb, ng);
        came.set(nb, cur);
        open.push(nb, ng + indexDistance(nb, to, W));
      }
    }
  }
  return null;
}
