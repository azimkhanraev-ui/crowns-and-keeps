import * as THREE from 'three';
import { CLIFF, FX, T, cornerH, fbm, hash2, type GameMap } from '@ck/shared';
import { terrainMaterial } from './materials';
import { terrainTextures, waterNormals } from './textures';

/** Сторона чанка в тайлах: каждый чанк — отдельный меш, Three отсекает невидимые */
export const CHUNK = 64;

/** Высота угла тайла в единицах мира (1 единица = 1 тайл) */
export const toWorld = (fx: number) => fx / FX;

/** Веса текстур по типу тайла: [трава, сухая, земля, скала, песок, снег, грязь] */
type W = [number, number, number, number, number, number, number];
function tileWeights(climate: GameMap['climate'], t: number): W {
  if (climate === 'winter') {
    if (t === T.grass) return [0.15, 0, 0.05, 0, 0, 0.8, 0];
    if (t === T.forest) return [0.1, 0, 0.25, 0, 0, 0.65, 0];
  }
  if (climate === 'desert') {
    if (t === T.grass) return [0.3, 0.6, 0.1, 0, 0, 0, 0];
    if (t === T.forest) return [0.45, 0.3, 0.25, 0, 0, 0, 0];
  }
  switch (t) {
    case T.grass:
      return [1, 0, 0, 0, 0, 0, 0];
    case T.forest:
      return [0.55, 0.15, 0.3, 0, 0, 0, 0];
    case T.rock:
      return [0, 0.1, 0.1, 0.8, 0, 0, 0];
    case T.water:
      return [0, 0, 0, 0, 1, 0, 0];
    case T.river:
    case T.bridge:
      return [0, 0, 0, 0, 0.3, 0, 0.7];
    case T.ford:
      return [0, 0, 0.35, 0, 0.25, 0, 0.4];
    case T.swamp:
      return [0.3, 0, 0, 0, 0, 0, 0.7];
    case T.sand:
      return [0, 0.1, 0, 0, 0.9, 0, 0];
    case T.snow:
      return [0, 0, 0, 0.15, 0, 0.85, 0];
    case T.road:
      return [0, 0.1, 0.9, 0, 0, 0, 0];
    default:
      return [1, 0, 0, 0, 0, 0, 0];
  }
}

/** Веса и оттенок угла: тайлы вокруг, склон → скала, утоптанная земля у крепостей, пятна */
function cornerSurface(m: GameMap, x: number, y: number, w: W, tint: THREE.Color) {
  w.fill(0);
  let n = 0;
  let steep = 0;
  for (const [tx, ty] of [
    [x - 1, y - 1],
    [x, y - 1],
    [x - 1, y],
    [x, y],
  ] as const) {
    if (tx < 0 || ty < 0 || tx >= m.size || ty >= m.size) continue;
    const tw = tileWeights(m.climate, m.terrain[ty * m.size + tx]!);
    for (let k = 0; k < 7; k++) w[k] += tw[k]!;
    n++;
    const a = cornerH(m, tx, ty);
    const bb = cornerH(m, tx + 1, ty);
    const cc = cornerH(m, tx, ty + 1);
    const d = cornerH(m, tx + 1, ty + 1);
    steep = Math.max(steep, Math.max(a, bb, cc, d) - Math.min(a, bb, cc, d));
  }
  for (let k = 0; k < 7; k++) w[k] /= n;
  // Пятна голой земли и сухой травы
  if (m.climate !== 'winter') {
    const bare = Math.max(0, fbm(97, x, y, 1 / 9, 3) - 0.66) * 3;
    const take = Math.min(w[0], bare);
    w[0] -= take;
    w[2] += take;
  }
  // Утоптанная земля вокруг крепостей
  for (const s of m.starts) {
    const d = Math.hypot(x - s.x, y - s.y);
    if (d < 9) {
      const k = Math.min(1, (9 - d) / 4) * (0.55 + 0.45 * fbm(98, x, y, 1 / 3, 2));
      for (let i = 0; i < 7; i++) w[i] *= 1 - k;
      w[2] += k;
    }
  }
  // Склон: чем круче, тем больше голой скалы
  const r = Math.min(1, Math.max(0, (steep - CLIFF * 0.35) / (CLIFF * 0.55)));
  if (r > 0) {
    for (let i = 0; i < 7; i++) w[i] *= 1 - r;
    w[3] += r;
  }
  // Оттенок: лёгкая вариация и затенение во впадинах (дешёвый ambient occlusion)
  const here = cornerH(m, x, y);
  let around = 0;
  let cnt = 0;
  for (const [dx, dy] of [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2],
  ] as const) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx > m.size || ny > m.size) continue;
    around += cornerH(m, nx, ny);
    cnt++;
  }
  const cavity = cnt ? (around / cnt - here) / FX : 0;
  const ao = 1 - Math.min(0.28, Math.max(0, cavity) * 0.35);
  const v = (0.94 + hash2(17, x >> 2, y >> 2) * 0.08 + hash2(18, x, y) * 0.04) * ao;
  tint.setRGB(v, v, v);
}

/** Строит ландшафт по чанкам */
export function buildTerrain(m: GameMap, cheap = false): THREE.Group {
  const group = new THREE.Group();
  group.name = 'terrain';
  const material = terrainMaterial(terrainTextures(m.climate), cheap);
  const color = new THREE.Color();
  const w: W = [0, 0, 0, 0, 0, 0, 0];
  const chunks = Math.ceil(m.size / CHUNK);
  for (let cy = 0; cy < chunks; cy++)
    for (let cx = 0; cx < chunks; cx++) {
      const x0 = cx * CHUNK;
      const y0 = cy * CHUNK;
      const cw = Math.min(CHUNK, m.size - x0);
      const ch = Math.min(CHUNK, m.size - y0);
      const vw = cw + 1;
      const vh = ch + 1;
      const pos = new Float32Array(vw * vh * 3);
      const col = new Float32Array(vw * vh * 3);
      const w0 = new Float32Array(vw * vh * 4);
      const w1 = new Float32Array(vw * vh * 4);
      for (let j = 0; j < vh; j++)
        for (let i = 0; i < vw; i++) {
          const x = x0 + i;
          const y = y0 + j;
          const k = j * vw + i;
          pos[k * 3] = x;
          pos[k * 3 + 1] = toWorld(cornerH(m, x, y));
          pos[k * 3 + 2] = y;
          cornerSurface(m, x, y, w, color);
          col[k * 3] = color.r;
          col[k * 3 + 1] = color.g;
          col[k * 3 + 2] = color.b;
          w0.set([w[0], w[1], w[2], w[3]], k * 4);
          w1.set([w[4], w[5], w[6], 0], k * 4);
        }
      const index: number[] = [];
      for (let j = 0; j < ch; j++)
        for (let i = 0; i < cw; i++) {
          const a = j * vw + i;
          const b = a + 1;
          const c = a + vw;
          const d = c + 1;
          // Диагональ по меньшему перепаду — меньше «пилы» на склонах
          const hA = pos[a * 3 + 1]!;
          const hB = pos[b * 3 + 1]!;
          const hC = pos[c * 3 + 1]!;
          const hD = pos[d * 3 + 1]!;
          if (Math.abs(hA - hD) < Math.abs(hB - hC)) index.push(a, c, d, a, d, b);
          else index.push(a, c, b, b, c, d);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aW0', new THREE.BufferAttribute(w0, 4));
      geo.setAttribute('aW1', new THREE.BufferAttribute(w1, 4));
      geo.setIndex(index);
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      mesh.name = `chunk-${cx}-${cy}`;
      group.add(mesh);
    }
  return group;
}

/** Вода: море одной плоскостью, реки и броды — квадами на уровне их воды */
export function buildWater(m: GameMap): THREE.Group {
  const group = new THREE.Group();
  group.name = 'water';
  const normals = waterNormals();
  normals.repeat.set(0.12, 0.12);
  const sea = new THREE.MeshStandardMaterial({
    color: m.climate === 'winter' ? 0x4d6f85 : 0x2f6482,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
    normalMap: normals,
    normalScale: new THREE.Vector2(0.6, 0.6),
    envMapIntensity: 1.4,
  });
  group.userData.normals = normals;
  if (m.terrain.some((t) => t === T.water)) {
    const pg = new THREE.PlaneGeometry(m.size + 400, m.size + 400);
    // UV в мировых единицах, чтобы рябь у моря и рек была одного масштаба
    const puv = pg.getAttribute('uv');
    for (let k = 0; k < puv.count; k++)
      puv.setXY(k, puv.getX(k) * (m.size + 400), puv.getY(k) * (m.size + 400));
    const plane = new THREE.Mesh(pg, sea);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(m.size / 2, toWorld(m.seaLevel) - 0.05, m.size / 2);
    plane.receiveShadow = true;
    group.add(plane);
  }
  const pos: number[] = [];
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++) {
      const i = y * m.size + x;
      const s = m.waterSurface[i]!;
      const t = m.terrain[i]!;
      if (!s || (t !== T.river && t !== T.ford && t !== T.bridge)) continue;
      const h = toWorld(s) - 0.08;
      // Квад чуть шире тайла, чтобы соседние квады перекрывались без щелей
      pos.push(x - 0.05, h, y - 0.05, x - 0.05, h, y + 1.05, x + 1.05, h, y - 0.05);
      pos.push(x + 1.05, h, y - 0.05, x - 0.05, h, y + 1.05, x + 1.05, h, y + 1.05);
    }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // UV по мировым координатам — рябь непрерывна между квадами
    const uv: number[] = [];
    for (let k = 0; k < pos.length; k += 3) uv.push(pos[k]!, pos[k + 2]!);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const rivers = new THREE.Mesh(geo, sea.clone());
    (rivers.material as THREE.MeshStandardMaterial).color.set(m.climate === 'winter' ? 0x5d8398 : 0x3b7591);
    rivers.receiveShadow = true;
    group.add(rivers);
  }
  return group;
}
