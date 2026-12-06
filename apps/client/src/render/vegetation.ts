import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Процедурная растительность и камни: кроны из «облаков» листвы с мягкими нормалями
 * (освещаются как единый объём), стволы с ветвями, ели из ярусов лап, кусты,
 * скалы из искажённых шумом многогранников.
 */

function hash(seed: number, i: number): number {
  let n = (i * 374761393 + seed * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/** Гладкий 3D-шум из суммы синусов (для формы скал и крон; детерминированный) */
function noise3(seed: number, x: number, y: number, z: number): number {
  const a = hash(seed, 1) * 6.28;
  const b = hash(seed, 2) * 6.28;
  return (
    Math.sin(x * 1.7 + a) * Math.cos(y * 1.3 + b) * 0.5 +
    Math.sin(z * 2.1 + y * 0.7 + b) * 0.3 +
    Math.cos(x * 3.3 - z * 2.9 + a) * 0.2
  );
}

function setColor(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => THREE.Color) {
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const col = fn(p.getX(i), p.getY(i), p.getZ(i));
    c[i * 3] = col.r;
    c[i * 3 + 1] = col.g;
    c[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  return out;
}

/** Облако листвы: искажённая сфера, нормали — от центра кроны (мягкий объём) */
function leafBlob(
  seed: number,
  c: THREE.Vector3,
  r: number,
  crown: THREE.Vector3,
  base: THREE.Color,
  minY: number,
  maxY: number,
  detail = 1,
): THREE.BufferGeometry {
  const g = clean(new THREE.IcosahedronGeometry(r, detail));
  const p = g.getAttribute('position');
  const n = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    const k =
      1 + noise3(seed, v.x * 3, v.y * 3, v.z * 3) * 0.28 + noise3(seed + 3, v.x * 9, v.y * 9, v.z * 9) * 0.1;
    v.multiplyScalar(k);
    v.y *= 0.85;
    v.add(c);
    p.setXYZ(i, v.x, v.y, v.z);
    const nn = v.clone().sub(crown).normalize();
    n.set([nn.x, nn.y, nn.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  const col = new THREE.Color();
  setColor(g, (x, y, z) => {
    const t = Math.max(0, Math.min(1, (y - minY) / Math.max(0.01, maxY - minY)));
    // Снизу и внутри — тень, сверху — освещённая листва
    const k = 0.72 + t * 0.5 + hash(seed, Math.round((x + z) * 40)) * 0.06;
    return col.copy(base).multiplyScalar(k);
  });
  return g;
}

function trunk(h: number, r0: number, r1: number, color: number, lean = 0): THREE.BufferGeometry {
  const g = clean(new THREE.CylinderGeometry(r1, r0, h, 7, 2));
  g.translate(0, h / 2, 0);
  if (lean) g.rotateZ(lean);
  const c = new THREE.Color(color);
  const col = new THREE.Color();
  setColor(g, (_x, y) => col.copy(c).multiplyScalar(0.7 + (y / h) * 0.4));
  return g;
}

function merged(parts: THREE.BufferGeometry[], recomputeNormals = false): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false)!;
  if (recomputeNormals) g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Лиственное дерево: ствол, 2–3 ветви, крона из 5–8 облаков */
export function broadleaf(seed: number, leaf: number, bark = 0x5e4630, lo = false): THREE.BufferGeometry {
  const H = 0.9 + hash(seed, 3) * 0.4;
  const parts: THREE.BufferGeometry[] = [trunk(H + 0.25, 0.11, 0.07, bark)];
  for (let b = 0; b < (lo ? 0 : 3); b++) {
    const a = hash(seed, 10 + b) * 6.28;
    const br = trunk(0.5, 0.05, 0.03, bark, 0.7);
    br.rotateY(a);
    br.translate(0, H * (0.6 + b * 0.12), 0);
    parts.push(br);
  }
  const crown = new THREE.Vector3(0, H + 0.45, 0);
  const R = 0.62 + hash(seed, 4) * 0.25;
  const base = new THREE.Color(leaf);
  const n = lo ? 4 : 8 + Math.floor(hash(seed, 5) * 5);
  const blobs: THREE.Vector3[] = [crown.clone()];
  for (let i = 1; i < n; i++) {
    const a = hash(seed, 20 + i) * 6.28;
    const e = (hash(seed, 40 + i) - 0.3) * 1.2;
    const d = 0.45 + hash(seed, 90 + i) * 0.35;
    blobs.push(crown.clone().add(new THREE.Vector3(Math.cos(a) * R * d, e * R * 0.6, Math.sin(a) * R * d)));
  }
  const minY = crown.y - R;
  const maxY = crown.y + R * 1.1;
  blobs.forEach((c, i) => {
    const tone = base
      .clone()
      .offsetHSL((hash(seed, 60 + i) - 0.5) * 0.03, 0, (hash(seed, 70 + i) - 0.5) * 0.06);
    // Вблизи — крупные облака детальнее; издалека — меньше облаков, но крупнее
    const r = R * (i ? (lo ? 0.5 : 0.38) + hash(seed, 80 + i) * 0.18 : lo ? 0.72 : 0.62);
    parts.push(leafBlob(seed * 13 + i, c, r, crown, tone, minY, maxY, lo || i > 1 ? 0 : 1));
  });
  return merged(parts);
}

/** Ель: ярусы «лап» — искажённые конусы с опущенными краями */
export function conifer(seed: number, needle: number, snow = false, lo = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [trunk(0.6, 0.08, 0.05, 0x4e3a28)];
  const tiers = lo ? 3 : 4 + Math.floor(hash(seed, 1) * 2);
  const base = new THREE.Color(needle);
  const col = new THREE.Color();
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers;
    const r = 0.62 * (1 - k * 0.75);
    const h = 0.55 * (1 - k * 0.35);
    const y = 0.35 + t * 0.36;
    const g = clean(new THREE.ConeGeometry(r, h, lo ? 6 : 9, lo ? 1 : 2, true));
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const rr = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      // Неровный край лап, края немного опущены
      const jag = 1 + Math.sin(a * 9 + seed + t) * 0.12;
      p.setXYZ(i, x * jag, p.getY(i) - rr * 0.25, z * jag);
    }
    g.translate(0, y + h / 2, 0);
    const cy = y;
    setColor(g, (_x, yy) => {
      const top = Math.max(0, Math.min(1, (yy - cy) / h));
      if (snow && top > 0.55) return col.set(0xeef3f6);
      return col.copy(base).multiplyScalar(0.5 + top * 0.5 + k * 0.15);
    });
    parts.push(g);
  }
  return merged(parts, true);
}

/** Куст: 3–4 небольших облака листвы у земли */
export function bush(seed: number, leaf: number): THREE.BufferGeometry {
  const center = new THREE.Vector3(0, 0.18, 0);
  const base = new THREE.Color(leaf);
  const parts: THREE.BufferGeometry[] = [];
  const n = 3 + Math.floor(hash(seed, 1) * 2);
  for (let i = 0; i < n; i++) {
    const a = hash(seed, 10 + i) * 6.28;
    const c = new THREE.Vector3(Math.cos(a) * 0.18, 0.16 + hash(seed, 20 + i) * 0.08, Math.sin(a) * 0.18);
    parts.push(
      leafBlob(seed * 7 + i, i ? c : center, 0.2 + hash(seed, 30 + i) * 0.08, center, base, 0, 0.45, 0),
    );
  }
  return merged(parts);
}

/** Скала: многогранник, искажённый шумом, с плоским низом; тёмная у земли */
export function rock(seed: number, tint = 0xffffff, flatten = 0.75): THREE.BufferGeometry {
  const g = clean(new THREE.IcosahedronGeometry(1, 1));
  const p = g.getAttribute('position');
  // Одинаковые вершины смещаются одинаково (без щелей): шум от исходной позиции
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k =
      1 + noise3(seed, x * 1.6, y * 1.6, z * 1.6) * 0.35 + noise3(seed + 7, x * 4, y * 4, z * 4) * 0.08;
    let ny = y * k * flatten;
    if (ny < -0.25) ny = -0.25 - (ny + 0.25) * 0.15; // плоский низ, уходит в землю
    p.setXYZ(i, x * k, ny, z * k);
  }
  g.computeVertexNormals();
  const base = new THREE.Color(tint);
  const col = new THREE.Color();
  setColor(g, (_x, y) =>
    col.copy(base).multiplyScalar(0.55 + Math.max(0, Math.min(1, (y + 0.3) / 1.1)) * 0.5),
  );
  g.computeBoundingSphere();
  return g;
}

/** Пучок травы: три пересекающиеся карточки */
export function tuft(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(0.55, 0.34);
    g.translate(0, 0.17, 0);
    g.rotateY((i * Math.PI) / 3);
    parts.push(g);
  }
  const g = mergeGeometries(parts, false)!;
  const col = new THREE.Color();
  setColor(g, () => col.setRGB(1, 1, 1));
  return g;
}
