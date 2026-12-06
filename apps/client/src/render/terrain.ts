import * as THREE from 'three';
import { CLIFF, FX, T, cornerH, fbm, hash2, type GameMap } from '@ck/shared';
import { ROCK_COLOR, terrainColor } from './palette';

/** Сторона чанка в тайлах: каждый чанк — отдельный меш, Three отсекает невидимые */
export const CHUNK = 64;

/** Высота угла тайла в единицах мира (1 единица = 1 тайл) */
export const toWorld = (fx: number) => fx / FX;

/** Шумовая текстура «зерна» земли: умножается на цвет вершин, даёт фактуру травы и камня */
function detailTexture(): THREE.Texture {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      // Несколько октав мелкого шума с бесшовным повтором
      const v =
        0.55 * hash2(1, x % N, y % N) +
        0.3 * hash2(2, (x >> 1) % (N / 2), (y >> 1) % (N / 2)) +
        0.15 * hash2(3, (x >> 3) % (N / 8), (y >> 3) % (N / 8));
      const k = Math.round(205 + v * 50);
      const i = (y * N + x) * 4;
      img.data[i] = k;
      img.data[i + 1] = k;
      img.data[i + 2] = k;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Цвет угла: среднее соседних тайлов, на склонах — камень, плюс крупные пятна шума */
function cornerColor(m: GameMap, x: number, y: number, out: THREE.Color) {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  let steep = 0;
  for (const [tx, ty] of [
    [x - 1, y - 1],
    [x, y - 1],
    [x - 1, y],
    [x, y],
  ] as const) {
    if (tx < 0 || ty < 0 || tx >= m.size || ty >= m.size) continue;
    const i = ty * m.size + tx;
    let t = m.terrain[i]!;
    if (t === T.bridge) t = T.river;
    const c = terrainColor(m.climate, t);
    r += c[0];
    g += c[1];
    b += c[2];
    n++;
    const a = cornerH(m, tx, ty);
    const bb = cornerH(m, tx + 1, ty);
    const cc = cornerH(m, tx, ty + 1);
    const d = cornerH(m, tx + 1, ty + 1);
    steep = Math.max(steep, Math.max(a, bb, cc, d) - Math.min(a, bb, cc, d));
  }
  r /= n;
  g /= n;
  b /= n;
  // Склон: ближе к обрыву — больше камня
  const k = Math.min(1, Math.max(0, (steep - CLIFF * 0.45) / (CLIFF * 0.6)));
  r += (ROCK_COLOR[0] - r) * k;
  g += (ROCK_COLOR[1] - g) * k;
  b += (ROCK_COLOR[2] - b) * k;
  // Пятна: сухая трава, сочная зелень, мелкая рябь — земля не выглядит однотонной
  const dry = Math.max(0, fbm(91, x, y, 1 / 22, 3) - 0.52) * 2.2 * (1 - k);
  const lush = Math.max(0, 0.48 - fbm(92, x, y, 1 / 15, 3)) * 1.6 * (1 - k);
  r += (0.62 - r) * dry * 0.6 - r * lush * 0.25;
  g += (0.58 - g) * dry * 0.45 + 0.05 * lush;
  b += (0.3 - b) * dry * 0.5 - b * lush * 0.2;
  const v = 0.92 + hash2(17, x >> 2, y >> 2) * 0.08 + hash2(18, x, y) * 0.06;
  out.setRGB(r * v, g * v, b * v, THREE.SRGBColorSpace);
}

/** Строит ландшафт по чанкам */
export function buildTerrain(m: GameMap): THREE.Group {
  const group = new THREE.Group();
  group.name = 'terrain';
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detailTexture(),
    roughness: 0.95,
    metalness: 0,
  });
  const color = new THREE.Color();
  const chunks = Math.ceil(m.size / CHUNK);
  for (let cy = 0; cy < chunks; cy++)
    for (let cx = 0; cx < chunks; cx++) {
      const x0 = cx * CHUNK;
      const y0 = cy * CHUNK;
      const w = Math.min(CHUNK, m.size - x0);
      const h = Math.min(CHUNK, m.size - y0);
      const vw = w + 1;
      const vh = h + 1;
      const pos = new Float32Array(vw * vh * 3);
      const col = new Float32Array(vw * vh * 3);
      const uv = new Float32Array(vw * vh * 2);
      for (let j = 0; j < vh; j++)
        for (let i = 0; i < vw; i++) {
          const x = x0 + i;
          const y = y0 + j;
          const k = j * vw + i;
          pos[k * 3] = x;
          pos[k * 3 + 1] = toWorld(cornerH(m, x, y));
          pos[k * 3 + 2] = y;
          cornerColor(m, x, y, color);
          col[k * 3] = color.r;
          col[k * 3 + 1] = color.g;
          col[k * 3 + 2] = color.b;
          uv[k * 2] = x / 4;
          uv[k * 2 + 1] = y / 4;
        }
      const index: number[] = [];
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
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
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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
  const sea = new THREE.MeshStandardMaterial({
    color: m.climate === 'winter' ? 0x5d7f95 : 0x3c7394,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  if (m.terrain.some((t) => t === T.water)) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(m.size + 400, m.size + 400), sea);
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
    geo.computeVertexNormals();
    const rivers = new THREE.Mesh(geo, sea.clone());
    (rivers.material as THREE.MeshStandardMaterial).color.set(m.climate === 'winter' ? 0x6d93a8 : 0x4a86a3);
    rivers.receiveShadow = true;
    group.add(rivers);
  }
  return group;
}
