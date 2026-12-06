import * as THREE from 'three';
import { CLIFF, DEPOSIT, FX, T, cornerH, groundAt, hash2, type GameMap } from '@ck/shared';
import { assemble, box, modelMaterial } from './geom';
import { CHUNK, toWorld } from './terrain';
import { broadleaf, bush, conifer, rock, tuft } from './vegetation';
import { grassCardMaterial, triplanarMaterial } from './materials';
import { leafTexture, terrainTextures, tuftTexture } from './textures';

/** Модели деревьев по климату: несколько вариантов каждой породы; lo — упрощённые для дальнего плана */
function treeModels(climate: GameMap['climate'], lo: boolean): THREE.BufferGeometry[] {
  if (climate === 'winter') return [1, 2, 3, 4].map((i) => conifer(i, i % 2 ? 0x2c4a36 : 0x35563d, true, lo));
  if (climate === 'desert')
    return [
      broadleaf(11, 0x7a8a3a, 0x7a5a38, lo),
      broadleaf(12, 0x6d8236, 0x7a5a38, lo),
      conifer(13, 0x4f6a3a, false, lo),
    ];
  return [
    broadleaf(1, 0x4f7a2a, undefined, lo),
    broadleaf(2, 0x5f8530, undefined, lo),
    broadleaf(3, 0x46702c, undefined, lo),
    broadleaf(4, 0x6a8a34, undefined, lo),
    conifer(5, 0x2c5232, false, lo),
    conifer(6, 0x325a36, false, lo),
  ];
}

interface Item {
  x: number;
  y: number;
  z: number;
  rot: number;
  s: number;
  sy?: number;
  tint: number;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], shadow = true) {
  const inst = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach((it, k) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.rot, 0);
    dummy.scale.set(it.s, it.s * (it.sy ?? 1), it.s);
    dummy.updateMatrix();
    inst.setMatrixAt(k, dummy.matrix);
    inst.setColorAt(k, color.setScalar(it.tint));
  });
  inst.castShadow = shadow;
  inst.receiveShadow = true;
  inst.computeBoundingSphere();
  return inst;
}

const tileSlope = (m: GameMap, x: number, y: number) => {
  const a = cornerH(m, x, y);
  const b = cornerH(m, x + 1, y);
  const c = cornerH(m, x, y + 1);
  const d = cornerH(m, x + 1, y + 1);
  return { slope: Math.max(a, b, c, d) - Math.min(a, b, c, d), low: Math.min(a, b, c, d) };
};

/**
 * Деревья, кусты, скалы и трава, сгруппированные по чанкам (у каждого чанка свои InstancedMesh).
 * Трава — в отдельной группе: мир показывает её только рядом с камерой.
 */
export function buildProps(m: GameMap): { props: THREE.Group; grass: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'props';
  const grassGroup = new THREE.Group();
  grassGroup.name = 'grass';
  const trees = treeModels(m.climate, false);
  const treesLo = treeModels(m.climate, true);
  const tex = terrainTextures(m.climate);
  const rockMat = triplanarMaterial(tex.rock, { scale: 0.55, space: 'world', flat: true, bump: 1.6 });
  // Листва: текстура листьев в трёхпланарной проекции + рельеф, цвет породы — из вершин
  const plantMat = triplanarMaterial(leafTexture(), {
    scale: 1.6,
    space: 'world',
    bump: 2.5,
    roughness: 0.95,
  });
  const grassMat = grassCardMaterial(tuftTexture());
  group.userData.grassMat = grassMat;
  const rocks = [1, 2, 3, 4, 5].map((i) => rock(i));
  const ore = [6, 7].map((i) => rock(i, 0xb07a5e));
  const pale = [8, 9].map((i) => rock(i, 0xe6e0d2));
  const bushes =
    m.climate === 'winter'
      ? [bush(1, 0x5a6b55)]
      : m.climate === 'desert'
        ? [bush(1, 0x7d8a45), bush(2, 0x8f8a50)]
        : [bush(1, 0x4f7a2c), bush(2, 0x5d8434), bush(3, 0x3f6a2a)];
  const tuftGeo = tuft();
  const chunks = Math.ceil(m.size / CHUNK);
  const gy = (px: number, pz: number) => toWorld(groundAt(m, Math.round(px * FX), Math.round(pz * FX)));
  for (let cy = 0; cy < chunks; cy++)
    for (let cx = 0; cx < chunks; cx++) {
      const treeB: Item[][] = trees.map(() => []);
      const rockB: Item[][] = rocks.map(() => []);
      const oreB: Item[][] = ore.map(() => []);
      const paleB: Item[][] = pale.map(() => []);
      const bushB: Item[][] = bushes.map(() => []);
      const tufts: Item[] = [];
      for (let y = cy * CHUNK; y < Math.min(m.size, (cy + 1) * CHUNK); y++)
        for (let x = cx * CHUNK; x < Math.min(m.size, (cx + 1) * CHUNK); x++) {
          const i = y * m.size + x;
          const t = m.terrain[i]!;
          const n = m.trees[i]!;
          for (let k = 0; k < n; k++) {
            const jx = hash2(11 + k, x, y);
            const jy = hash2(23 + k, x, y);
            const px = x + 0.15 + jx * 0.7;
            const pz = y + 0.15 + jy * 0.7;
            const kind = Math.floor(hash2(31 + k, x, y) * trees.length);
            treeB[kind]!.push({
              x: px,
              y: gy(px, pz) - 0.05,
              z: pz,
              rot: jx * 6.28,
              s: 0.8 + jy * 0.55,
              tint: 0.85 + hash2(41 + k, x, y) * 0.3,
            });
          }
          const d = m.deposit[i];
          const { slope, low } = tileSlope(m, x, y);
          if (d === DEPOSIT.stone || d === DEPOSIT.iron) {
            // Залежь: 2–3 камня, светлый известняк или ржавая руда
            const B = d === DEPOSIT.stone ? paleB : oreB;
            const cnt = 2 + Math.floor(hash2(55, x, y) * 2);
            for (let k = 0; k < cnt; k++) {
              const px = x + 0.2 + hash2(56 + k, x, y) * 0.6;
              const pz = y + 0.2 + hash2(60 + k, x, y) * 0.6;
              const s = 0.28 + hash2(64 + k, x, y) * 0.22;
              B[Math.floor(hash2(68 + k, x, y) * B.length)]!.push({
                x: px,
                y: gy(px, pz),
                z: pz,
                rot: hash2(70 + k, x, y) * 6.28,
                s,
                sy: 0.9,
                tint: 0.85 + hash2(72 + k, x, y) * 0.25,
              });
            }
          } else if (slope > CLIFF * 0.5 && hash2(51, x, y) < 0.55) {
            // Скальные выходы на крутых склонах: крупные глыбы, утопленные в склон
            const s = 0.55 + Math.min(1, slope / (CLIFF * 2)) * 0.9 + hash2(53, x, y) * 0.35;
            rockB[Math.floor(hash2(54, x, y) * rocks.length)]!.push({
              x: x + 0.5,
              y: toWorld(low) + s * 0.25,
              z: y + 0.5,
              rot: hash2(52, x, y) * 6.28,
              s,
              sy: 0.8 + hash2(57, x, y) * 0.6,
              tint: 0.85 + hash2(58, x, y) * 0.25,
            });
          } else if ((t === T.rock && hash2(51, x, y) < 0.3) || (t === T.grass && hash2(59, x, y) < 0.004)) {
            const s = 0.3 + hash2(53, x, y) * 0.35;
            rockB[Math.floor(hash2(54, x, y) * rocks.length)]!.push({
              x: x + 0.5,
              y: gy(x + 0.5, y + 0.5),
              z: y + 0.5,
              rot: hash2(52, x, y) * 6.28,
              s,
              sy: 0.8,
              tint: 0.9 + hash2(58, x, y) * 0.2,
            });
          }
          // Кусты: на опушках и редко в поле
          const edge =
            t === T.grass &&
            (m.terrain[i - 1] === T.forest ||
              m.terrain[i + 1] === T.forest ||
              m.terrain[i - m.size] === T.forest ||
              m.terrain[i + m.size] === T.forest);
          if (
            (t === T.grass || t === T.forest) &&
            hash2(81, x, y) < (edge ? 0.35 : t === T.forest ? 0.15 : 0.035) &&
            slope < CLIFF * 0.5
          ) {
            const px = x + 0.2 + hash2(82, x, y) * 0.6;
            const pz = y + 0.2 + hash2(83, x, y) * 0.6;
            bushB[Math.floor(hash2(84, x, y) * bushes.length)]!.push({
              x: px,
              y: gy(px, pz) - 0.03,
              z: pz,
              rot: hash2(85, x, y) * 6.28,
              s: 0.8 + hash2(86, x, y) * 0.7,
              tint: 0.85 + hash2(87, x, y) * 0.3,
            });
          }
          // Пучки травы
          if (
            m.climate !== 'winter' &&
            (t === T.grass || t === T.forest || t === T.swamp) &&
            slope < CLIFF * 0.6
          ) {
            const cnt = hash2(91, x, y) < 0.45 ? 1 : hash2(92, x, y) < 0.25 ? 2 : 0;
            for (let k = 0; k < cnt; k++) {
              const px = x + hash2(93 + k, x, y);
              const pz = y + hash2(95 + k, x, y);
              tufts.push({
                x: px,
                y: gy(px, pz) - 0.02,
                z: pz,
                rot: hash2(97 + k, x, y) * 6.28,
                s: 0.7 + hash2(99 + k, x, y) * 0.7,
                tint: 0.75 + hash2(101 + k, x, y) * 0.4,
              });
            }
          }
        }
      treeB.forEach((all, k) => {
        // Деревья делятся на блоки 16×16 тайлов, чтобы уровень детализации переключался точнее
        const blocks = new Map<number, Item[]>();
        for (const it of all) {
          const key = (Math.floor(it.z / 16) << 16) | Math.floor(it.x / 16);
          let b = blocks.get(key);
          if (!b) blocks.set(key, (b = []));
          b.push(it);
        }
        for (const items of blocks.values()) addTrees(items, k);
      });
      function addTrees(items: Item[], k: number) {
        // Две версии деревьев чанка: мир включает детальную вблизи и простую вдали
        const hi = instanced(trees[k]!, plantMat, items);
        hi.userData.lod = 'hi';
        const lo = instanced(treesLo[k]!, plantMat, items);
        lo.userData.lod = 'lo';
        group.add(hi, lo);
      }
      rockB.forEach((items, k) => items.length && group.add(instanced(rocks[k]!, rockMat, items)));
      oreB.forEach((items, k) => items.length && group.add(instanced(ore[k]!, rockMat, items)));
      paleB.forEach((items, k) => items.length && group.add(instanced(pale[k]!, rockMat, items)));
      bushB.forEach((items, k) => items.length && group.add(instanced(bushes[k]!, plantMat, items)));
      if (tufts.length) grassGroup.add(instanced(tuftGeo, grassMat, tufts, false));
    }
  group.add(buildBridges(m));
  return { props: group, grass: grassGroup };
}

/** Мосты: настил из досок с перилами над каждым тайлом моста */
function buildBridges(m: GameMap): THREE.Object3D {
  const deck = assemble([
    { geo: box(1.02, 0.08, 1.02), color: 0x8a6438, at: [0, 0, 0] },
    { geo: box(1.02, 0.02, 0.06), color: 0x6e4e2a, at: [0, 0.05, -0.3] },
    { geo: box(1.02, 0.02, 0.06), color: 0x6e4e2a, at: [0, 0.05, 0.3] },
    { geo: box(0.08, 0.3, 0.08), color: 0x5d4225, at: [0.45, 0.15, 0.48] },
    { geo: box(0.08, 0.3, 0.08), color: 0x5d4225, at: [0.45, 0.15, -0.48] },
    { geo: box(1.02, 0.05, 0.05), color: 0x6e4e2a, at: [0, 0.28, 0.48] },
    { geo: box(1.02, 0.05, 0.05), color: 0x6e4e2a, at: [0, 0.28, -0.48] },
    { geo: box(0.12, 1.4, 0.12), color: 0x4e3820, at: [0, -0.65, 0.4] },
    { geo: box(0.12, 1.4, 0.12), color: 0x4e3820, at: [0, -0.65, -0.4] },
  ]);
  const tiles: number[] = [];
  m.terrain.forEach((t, i) => t === T.bridge && tiles.push(i));
  const inst = new THREE.InstancedMesh(deck, modelMaterial(), Math.max(1, tiles.length));
  inst.count = tiles.length;
  const dummy = new THREE.Object3D();
  tiles.forEach((i, k) => {
    const x = i % m.size;
    const y = (i / m.size) | 0;
    // Перила вдоль моста: ориентация по соседям-мостам
    const alongX = m.terrain[i - 1] === T.bridge || m.terrain[i + 1] === T.bridge;
    dummy.position.set(x + 0.5, toWorld(groundAt(m, x * FX + FX / 2, y * FX + FX / 2)) - 0.04, y + 0.5);
    dummy.rotation.set(0, alongX ? 0 : Math.PI / 2, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(k, dummy.matrix);
  });
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}
