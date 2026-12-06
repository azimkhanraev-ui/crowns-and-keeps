import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Сборка low-poly моделей из примитивов: каждая часть получает свой цвет в атрибуте вершин,
 * затем части сливаются в одну геометрию (один вызов отрисовки на модель).
 */
export interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  /** Сдвиг, поворот (радианы, XYZ) и масштаб части */
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

const tmp = new THREE.Color();

export function colored(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  tmp.set(color);
  for (let i = 0; i < n; i++) {
    c[i * 3] = tmp.r;
    c[i * 3 + 1] = tmp.g;
    c[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

/** smooth: сохранить гладкие нормали частей (иначе — плоские грани, чёткий low-poly) */
export function assemble(parts: Part[], opts: { smooth?: boolean } = {}): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const geos = parts.map((p) => {
    const g = colored(p.geo, p.color);
    e.set(...(p.rot ?? [0, 0, 0]));
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(...(p.at ?? [0, 0, 0])), q, new THREE.Vector3(...(p.scale ?? [1, 1, 1])));
    g.applyMatrix4(m);
    return g;
  });
  const merged = mergeGeometries(geos, false)!;
  if (!opts.smooth) merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/** Материал для собранных моделей: цвет из вершин, плоское затенение — чёткий low-poly */
export function modelMaterial(opts: { flat?: boolean } = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: opts.flat ?? true,
  });
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
export const ico = (r: number, detail = 0) => new THREE.IcosahedronGeometry(r, detail);
export const dodeca = (r: number) => new THREE.DodecahedronGeometry(r, 0);
export const sphere = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
