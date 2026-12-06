import * as THREE from 'three';
import { ANIM, UNIT_TYPE_IDS } from '@ck/shared';
import { modelMaterial } from './geom';
import { PLAYER_COLORS } from './palette';
import { UNIT_MODELS, partGeometries, type Joint } from './unitModels';

/** Раскладка снимка юнитов из потока симуляции (Float32Array, по SNAP_STRIDE на юнита) */
export const SNAP_STRIDE = 12;
export const S = {
  id: 0,
  owner: 1,
  type: 2,
  x: 3,
  y: 4,
  z: 5,
  facing: 6,
  anim: 7,
  age: 8,
  hp: 9,
  moving: 10,
  flags: 11,
} as const;
export const FLAG = { manual: 1, block: 2, wounded: 4, hero: 8, mounted: 16, rally: 32 } as const;
/** Снаряды: x0 y0 z0 x1 y1 z1 t0 t1 kind */
export const PROJ_STRIDE = 9;

export interface UnitView {
  id: number;
  owner: number;
  type: number;
  /** Интерполированная позиция (мир: x, высота, z) */
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  next: THREE.Vector3;
  facing: number;
  prevFacing: number;
  anim: number;
  age: number;
  hp: number;
  moving: boolean;
  flags: number;
  phase: number;
  seen: number;
}

const MAX = 4096;

/**
 * Отрисовка всех бойцов: по InstancedMesh на каждую часть модели. Каждый кадр заново
 * собираются матрицы видимых бойцов (вне экрана — пропускаются, издалека — без мелких частей).
 */
export class UnitRenderer {
  readonly group = new THREE.Group();
  readonly views = new Map<number, UnitView>();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private counts = new Map<string, number>();
  private lastSnap = 0;
  private snapGen = 0;
  private projectiles: Float32Array = new Float32Array(0);
  private projMesh: THREE.InstancedMesh;
  private ringMesh: THREE.InstancedMesh;
  private simTick = 0;
  private tickAt = 0;
  private tickMs = 50;
  selected = new Set<number>();
  hovered = 0;

  constructor(private colorOf: (owner: number) => number) {
    const geos = partGeometries();
    const mat = modelMaterial({ flat: false });
    mat.roughness = 0.7;
    const teamKeys = new Set<string>();
    for (const m of Object.values(UNIT_MODELS)) for (const p of m.parts) if (p.team) teamKeys.add(p.key);
    for (const [key, geo] of Object.entries(geos)) {
      for (const team of [false, true]) {
        if (team && !teamKeys.has(key)) continue;
        const mesh = new THREE.InstancedMesh(geo, mat, MAX);
        mesh.count = 0;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        if (team) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.meshes.set(team ? key + '#team' : key, mesh);
        this.group.add(mesh);
      }
    }
    // Стрела: древко и наконечник вдоль +Y
    const arrow = new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4);
    this.projMesh = new THREE.InstancedMesh(arrow, new THREE.MeshBasicMaterial({ color: 0x3a2a1a }), 2048);
    this.projMesh.count = 0;
    this.projMesh.frustumCulled = false;
    this.group.add(this.projMesh);
    // Кольцо выделения
    const ring = new THREE.RingGeometry(0.34, 0.42, 20);
    ring.rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.InstancedMesh(
      ring,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
      MAX,
    );
    this.ringMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;
    this.group.add(this.ringMesh);
  }

  /** Новый снимок из симуляции */
  applySnapshot(tick: number, units: Float32Array, projectiles: Float32Array, tickMs: number) {
    const now = performance.now();
    this.snapGen++;
    this.simTick = tick;
    this.tickAt = now;
    this.tickMs = tickMs;
    this.lastSnap = now;
    this.projectiles = projectiles;
    for (let o = 0; o < units.length; o += SNAP_STRIDE) {
      const id = units[o + S.id]!;
      let v = this.views.get(id);
      const x = units[o + S.x]!;
      const y = units[o + S.y]!;
      const z = units[o + S.z]!;
      const f = units[o + S.facing]!;
      if (!v) {
        v = {
          id,
          owner: units[o + S.owner]!,
          type: units[o + S.type]!,
          pos: new THREE.Vector3(x, y, z),
          prev: new THREE.Vector3(x, y, z),
          next: new THREE.Vector3(x, y, z),
          facing: f,
          prevFacing: f,
          anim: 0,
          age: 0,
          hp: 1,
          moving: false,
          flags: 0,
          phase: (id * 0.37) % 6.28,
          seen: 0,
        };
        this.views.set(id, v);
      }
      v.prev.copy(v.pos);
      v.prevFacing = v.facing;
      v.next.set(x, y, z);
      v.facing = f;
      v.anim = units[o + S.anim]!;
      v.age = units[o + S.age]!;
      v.hp = units[o + S.hp]!;
      v.moving = units[o + S.moving]! > 0;
      v.flags = units[o + S.flags]!;
      v.seen = this.snapGen;
    }
    for (const [id, v] of this.views) if (v.seen !== this.snapGen) this.views.delete(id);
  }

  /** Дробный тик симуляции «сейчас» — для интерполяции и полёта стрел */
  get renderTick(): number {
    return this.simTick + Math.min(1.5, (performance.now() - this.tickAt) / this.tickMs);
  }

  private m = new THREE.Matrix4();
  private base = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v3 = new THREE.Vector3();
  private s3 = new THREE.Vector3();
  private col = new THREE.Color();
  private frustum = new THREE.Frustum();
  private sphere = new THREE.Sphere(new THREE.Vector3(), 1.4);

  /** Сборка матриц на кадр; override — позиция и поворот, которые рисовать вместо интерполяции (предсказание короля) */
  update(camera: THREE.Camera, dt: number, override?: { id: number; pos: THREE.Vector3; facing: number }) {
    const alpha = Math.min(1, (performance.now() - this.lastSnap) / this.tickMs);
    this.frustum.setFromProjectionMatrix(
      this.tmp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const k of this.counts.keys()) this.counts.set(k, 0);
    let rings = 0;
    const camPos = camera.position;
    for (const v of this.views.values()) {
      v.pos.lerpVectors(v.prev, v.next, alpha);
      let facing = lerpAngle(v.prevFacing, v.facing, alpha);
      if (override && override.id === v.id) {
        v.pos.copy(override.pos);
        facing = override.facing;
      }
      this.sphere.center.copy(v.pos);
      if (!this.frustum.intersectsSphere(this.sphere)) continue;
      const far = v.pos.distanceToSquared(camPos) > 75 * 75;
      if (v.moving) v.phase += dt * (UNIT_TYPE_IDS[v.type] === 'knight' ? 11 : 9);
      this.drawUnit(v, facing, far);
      if (this.selected.has(v.id) || this.hovered === v.id) {
        this.m.makeTranslation(v.pos.x, v.pos.y + 0.03, v.pos.z);
        this.ringMesh.setMatrixAt(rings, this.m);
        this.col.set(this.selected.has(v.id) ? 0x7cff6a : 0xff5040);
        this.ringMesh.setColorAt(rings++, this.col);
      }
    }
    for (const [k, mesh] of this.meshes) {
      mesh.count = this.counts.get(k) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.ringMesh.count = rings;
    this.ringMesh.instanceMatrix.needsUpdate = true;
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    this.drawProjectiles();
  }

  private drawUnit(v: UnitView, facing: number, far: boolean) {
    const type = UNIT_TYPE_IDS[v.type]!;
    const model = (v.flags & FLAG.mounted ? UNIT_MODELS.kingMounted : UNIT_MODELS[type])!;
    const t = v.age;
    // Корень: позиция, поворот (вперёд — +X, угол симуляции к +Z), падение при смерти
    let fall = 0;
    let sink = 0;
    let lean = 0;
    let crouch = 0;
    if (v.anim === ANIM.die) {
      fall = Math.min(1, t / 0.5) * (Math.PI / 2);
      sink = Math.max(0, t - 2) * 0.5;
    } else if (v.anim === ANIM.hit && t < 0.5) lean = -0.5 * Math.sin((t / 0.5) * Math.PI);
    else if (v.anim === ANIM.dodge && t < 0.4) crouch = Math.sin((t / 0.4) * Math.PI) * 0.25;
    this.e.set(0, -facing, 0);
    this.q.setFromEuler(this.e);
    this.v3.set(v.pos.x, v.pos.y - sink - crouch, v.pos.z);
    this.s3.setScalar(model.scale);
    this.base.compose(this.v3, this.q, this.s3);
    if (fall || lean) {
      this.e.set(0, 0, fall ? fall : lean);
      this.tmp.makeRotationFromEuler(this.e);
      this.base.multiply(this.tmp);
    }
    if (v.flags & FLAG.wounded) {
      // Раненый король: полупрозрачность не поддержана общим материалом — просто опущенная поза
      this.e.set(0, 0, -0.25);
      this.tmp.makeRotationFromEuler(this.e);
      this.base.multiply(this.tmp);
    }
    const team = this.colorOf(v.owner);
    const walk = v.moving && v.anim !== ANIM.die ? Math.sin(v.phase) : 0;
    const attacking = v.anim === ANIM.attack || v.anim === ANIM.heavy;
    const dur = v.anim === ANIM.heavy ? 0.9 : 0.5;
    const p = attacking ? Math.min(1, t / dur) : 0;
    // Удар: замах назад и рубящее движение вперёд
    const swing = attacking ? (p < 0.55 ? -2.4 * (p / 0.55) : -2.4 + 3.6 * ((p - 0.55) / 0.45)) : 0;
    const blocking = (v.flags & FLAG.block) !== 0 || v.anim === ANIM.block;
    for (const part of model.parts) {
      if (far && part.detail) continue;
      const rot = jointRotation(part.joint, walk, swing, blocking, v, model.mounted);
      this.e.set(rot[0], rot[1], rot[2]);
      this.tmp.makeRotationFromEuler(this.e);
      this.tmp.setPosition(part.pivot[0], part.pivot[1], part.pivot[2]);
      this.m.multiplyMatrices(this.base, this.tmp);
      const key = part.team ? part.key + '#team' : part.key;
      const mesh = this.meshes.get(key)!;
      const n = this.counts.get(key) ?? 0;
      if (n >= MAX) continue;
      mesh.setMatrixAt(n, this.m);
      if (part.team) {
        this.col.set(team);
        mesh.setColorAt(n, this.col);
      }
      this.counts.set(key, n + 1);
    }
  }

  private drawProjectiles() {
    const P = this.projectiles;
    const now = this.renderTick;
    let n = 0;
    const up = new THREE.Vector3(0, 1, 0);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const tan = new THREE.Vector3();
    for (let o = 0; o < P.length && n < 2048; o += PROJ_STRIDE) {
      const t0 = P[o + 6]!;
      const t1 = P[o + 7]!;
      const k = (now - t0) / Math.max(1, t1 - t0);
      if (k < 0 || k > 1) continue;
      a.set(P[o]!, P[o + 1]!, P[o + 2]!);
      b.set(P[o + 3]!, P[o + 4]!, P[o + 5]!);
      const h = Math.max(0.6, a.distanceTo(b) * 0.14);
      pos.lerpVectors(a, b, k).addScaledVector(up, 4 * h * k * (1 - k));
      tan
        .subVectors(b, a)
        .addScaledVector(up, 4 * h * (1 - 2 * k))
        .normalize();
      this.q.setFromUnitVectors(up, tan);
      this.m.compose(pos, this.q, this.s3.setScalar(1));
      this.projMesh.setMatrixAt(n++, this.m);
    }
    this.projMesh.count = n;
    this.projMesh.instanceMatrix.needsUpdate = true;
  }

  colorHex(owner: number) {
    return PLAYER_COLORS[owner % PLAYER_COLORS.length]!;
  }
}

/** Повороты суставов (Эйлер XYZ, радианы) для позы */
function jointRotation(
  joint: Joint,
  walk: number,
  swing: number,
  blocking: boolean,
  v: UnitView,
  mounted: boolean,
): [number, number, number] {
  switch (joint) {
    case 'legL':
      return [0, 0, walk * 0.6];
    case 'legR':
      return [0, 0, -walk * 0.6];
    case 'armL':
      if (blocking) return [-0.9, 0, 1.3];
      return [0, 0, mounted ? 0.4 : -walk * 0.5];
    case 'armR':
      if (swing) return [0, 0, swing];
      // Стрелок держит лук перед собой
      return [0, 0, mounted ? 0.5 : walk * 0.5 + (v.type === 2 || v.type === 3 ? 0.9 : 0.1)];
    case 'head':
      return [0, 0, 0];
    case 'hlegFL':
    case 'hlegBR':
      return [0, 0, walk * 0.7];
    case 'hlegFR':
    case 'hlegBL':
      return [0, 0, -walk * 0.7];
    default:
      return [0, 0, 0];
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
