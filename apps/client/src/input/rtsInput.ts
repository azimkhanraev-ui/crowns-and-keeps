import * as THREE from 'three';
import { signal } from '@preact/signals';
import { FX, UNIT_TYPE_IDS, type Command } from '@ck/shared';
import type { UnitRenderer, UnitView } from '../render/units';
import { FLAG } from '../render/units';

export type PendingOrder = 'attack' | 'patrol' | null;
/** Сводка выделения для нижней панели: тип → число */
export const selection = signal<{ type: string; count: number; hp: number }[]>([]);
export const pendingOrder = signal<PendingOrder>(null);

/**
 * RTS-управление: выделение рамкой и щелчком, двойной щелчок — все такого же типа на экране,
 * группы Ctrl+1..9, приказы правой кнопкой (по врагу — атака), Shift — в очередь.
 */
export class RtsInput {
  private dragStart: { x: number; y: number } | null = null;
  dragRect: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private groups = new Map<number, number[]>();
  private lastClick = { t: 0, id: 0 };
  private raycaster = new THREE.Raycaster();
  private v = new THREE.Vector3();

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: THREE.PerspectiveCamera,
    private units: UnitRenderer,
    private terrain: () => THREE.Object3D | null,
    private me: number,
    private send: (c: Command) => void,
  ) {}

  /** Экранные координаты точки мира (null — за камерой) */
  private toScreen(p: THREE.Vector3): { x: number; y: number } | null {
    this.v.set(p.x, p.y + 0.5, p.z).project(this.camera);
    if (this.v.z > 1) return null;
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((this.v.x + 1) / 2) * r.width, y: r.top + ((1 - this.v.y) / 2) * r.height };
  }

  /** Боец под курсором (ближайший в 18 пикселях) */
  unitAt(x: number, y: number, filter: (v: UnitView) => boolean): UnitView | null {
    let best: UnitView | null = null;
    let bestD = 18 * 18;
    for (const v of this.units.views.values()) {
      if (v.hp <= 0 || !filter(v)) continue;
      const s = this.toScreen(v.pos);
      if (!s) continue;
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  /** Точка земли под курсором */
  groundAt(x: number, y: number): THREE.Vector3 | null {
    const t = this.terrain();
    if (!t) return null;
    const r = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(
      new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1),
      this.camera,
    );
    const hit = this.raycaster.intersectObject(t, true)[0];
    return hit ? hit.point : null;
  }

  private mine = (v: UnitView) => v.owner === this.me;
  private enemy = (v: UnitView) => v.owner !== this.me;

  mouseDown(e: MouseEvent) {
    if (e.button === 0) {
      const o = pendingOrder.value;
      if (o) {
        const g = this.groundAt(e.clientX, e.clientY);
        if (g) this.order(o === 'patrol' ? 'patrol' : 'attackMove', g, e.shiftKey);
        pendingOrder.value = null;
        return;
      }
      this.dragStart = { x: e.clientX, y: e.clientY };
      this.dragRect = null;
    } else if (e.button === 2) {
      pendingOrder.value = null;
      const target = this.unitAt(e.clientX, e.clientY, this.enemy);
      const ids = this.selectedIds();
      if (!ids.length) return;
      if (target) {
        this.send({ type: 'attack', units: ids, target: target.id, queue: e.shiftKey });
        return;
      }
      const g = this.groundAt(e.clientX, e.clientY);
      if (g) this.order('move', g, e.shiftKey);
    }
  }

  mouseMove(e: MouseEvent) {
    if (this.dragStart) {
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (dx * dx + dy * dy > 36)
        this.dragRect = { x0: this.dragStart.x, y0: this.dragStart.y, x1: e.clientX, y1: e.clientY };
    }
    const h = this.unitAt(e.clientX, e.clientY, () => true);
    this.units.hovered = h?.id ?? 0;
  }

  mouseUp(e: MouseEvent) {
    if (e.button !== 0 || !this.dragStart) return;
    const add = e.shiftKey;
    if (this.dragRect) {
      const { x0, y0, x1, y1 } = this.dragRect;
      const [lx, hx] = [Math.min(x0, x1), Math.max(x0, x1)];
      const [ly, hy] = [Math.min(y0, y1), Math.max(y0, y1)];
      const picked: number[] = [];
      for (const v of this.units.views.values()) {
        if (!this.mine(v) || v.hp <= 0) continue;
        const s = this.toScreen(v.pos);
        if (s && s.x >= lx && s.x <= hx && s.y >= ly && s.y <= hy) picked.push(v.id);
      }
      // Рамкой король выделяется только вместе с армией, если в рамке больше никого — он сам
      const army = picked.filter((id) => !(this.units.views.get(id)!.flags & FLAG.hero));
      this.select(army.length ? army : picked, add);
    } else {
      const v = this.unitAt(e.clientX, e.clientY, this.mine);
      const now = performance.now();
      if (v && this.lastClick.id === v.id && now - this.lastClick.t < 350) {
        // Двойной щелчок: все бойцы этого типа на экране
        const r = this.canvas.getBoundingClientRect();
        const same: number[] = [];
        for (const o of this.units.views.values()) {
          if (!this.mine(o) || o.type !== v.type || o.hp <= 0) continue;
          const s = this.toScreen(o.pos);
          if (s && s.x >= r.left && s.x <= r.right && s.y >= r.top && s.y <= r.bottom) same.push(o.id);
        }
        this.select(same, add);
      } else this.select(v ? [v.id] : [], add);
      this.lastClick = { t: now, id: v?.id ?? 0 };
    }
    this.dragStart = null;
    this.dragRect = null;
  }

  keyDown(e: KeyboardEvent): boolean {
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) {
      const n = Number(digit[1]);
      if (e.ctrlKey) {
        this.groups.set(n, this.selectedIds());
        e.preventDefault();
      } else
        this.select(
          (this.groups.get(n) ?? []).filter((id) => this.units.views.has(id)),
          e.shiftKey,
        );
      return true;
    }
    const ids = this.selectedIds();
    switch (e.code) {
      case 'KeyH':
        if (ids.length) this.send({ type: 'hold', units: ids });
        return true;
      case 'KeyX':
        if (ids.length) this.send({ type: 'stop', units: ids });
        return true;
      case 'KeyG':
        pendingOrder.value = 'attack';
        return true;
      case 'KeyP':
        pendingOrder.value = 'patrol';
        return true;
      case 'Backspace':
        if (ids.length) this.send({ type: 'retreat', units: ids });
        return true;
      case 'Escape':
        if (pendingOrder.value) {
          pendingOrder.value = null;
          return true;
        }
        return false;
    }
    return false;
  }

  order(kind: 'move' | 'attackMove' | 'patrol', g: THREE.Vector3, queue: boolean) {
    const ids = this.selectedIds();
    if (!ids.length) return;
    const x = Math.max(0, Math.round(g.x * FX));
    const y = Math.max(0, Math.round(g.z * FX));
    if (kind === 'patrol') this.send({ type: 'patrol', units: ids, x, y });
    else this.send({ type: 'move', units: ids, x, y, queue, attack: kind === 'attackMove' });
  }

  selectedIds(): number[] {
    return [...this.units.selected].filter((id) => this.units.views.has(id));
  }

  select(ids: number[], add = false) {
    if (!add) this.units.selected.clear();
    for (const id of ids) this.units.selected.add(id);
    this.refresh();
  }

  /** Обновить сводку выделения (павшие исчезают) */
  refresh() {
    const by = new Map<string, { count: number; hp: number }>();
    for (const id of [...this.units.selected]) {
      const v = this.units.views.get(id);
      if (!v || v.hp <= 0) {
        this.units.selected.delete(id);
        continue;
      }
      const t = UNIT_TYPE_IDS[v.type]!;
      const e = by.get(t) ?? { count: 0, hp: 0 };
      e.count++;
      e.hp += v.hp;
      by.set(t, e);
    }
    const next = [...by].map(([type, e]) => ({ type, count: e.count, hp: e.hp / e.count }));
    const prev = selection.value;
    if (JSON.stringify(prev) !== JSON.stringify(next)) selection.value = next;
  }

  /** Оставить в выделении только бойцов одного типа (щелчок по карточке) */
  onlyType(type: string) {
    const ids = this.selectedIds().filter((id) => UNIT_TYPE_IDS[this.units.views.get(id)!.type] === type);
    this.select(ids);
  }
}
