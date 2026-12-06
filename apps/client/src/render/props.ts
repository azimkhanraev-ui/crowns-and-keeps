import * as THREE from 'three';
import { DEPOSIT, FX, T, groundAt, hash2, type GameMap } from '@ck/shared';
import { assemble, box, cone, cyl, dodeca, ico, modelMaterial } from './geom';
import { CHUNK, toWorld } from './terrain';

/** Модели деревьев по климату */
function treeModels(climate: GameMap['climate']): THREE.BufferGeometry[] {
  const trunk = 0x6b4a2b;
  if (climate === 'winter')
    return [
      assemble([
        { geo: cyl(0.06, 0.09, 0.6, 5), color: trunk, at: [0, 0.3, 0] },
        { geo: cone(0.55, 0.9, 7), color: 0x2f4f3a, at: [0, 0.9, 0] },
        { geo: cone(0.42, 0.7, 7), color: 0x36593f, at: [0, 1.35, 0] },
        { geo: cone(0.25, 0.45, 7), color: 0xeef3f5, at: [0, 1.75, 0] },
      ]),
      assemble([
        { geo: cyl(0.05, 0.08, 0.5, 5), color: trunk, at: [0, 0.25, 0] },
        { geo: cone(0.45, 1.2, 6), color: 0x2a4834, at: [0, 1.0, 0] },
        { geo: cone(0.3, 0.4, 6), color: 0xe6edf0, at: [0, 1.55, 0] },
      ]),
    ];
  if (climate === 'desert')
    return [
      assemble([
        { geo: cyl(0.05, 0.08, 1.4, 5), color: 0x8a6a40, at: [0, 0.7, 0], rot: [0.08, 0, 0.05] },
        { geo: cone(0.7, 0.25, 7), color: 0x5f7d2e, at: [0, 1.45, 0], rot: [Math.PI, 0, 0] },
      ]),
      assemble([
        { geo: cyl(0.06, 0.09, 0.7, 5), color: trunk, at: [0, 0.35, 0] },
        { geo: ico(0.55, 0), color: 0x6c7f35, at: [0, 0.95, 0], scale: [1.3, 0.55, 1.3] },
      ]),
    ];
  return [
    // Лиственное: несколько «облаков» кроны
    assemble([
      { geo: cyl(0.07, 0.11, 0.7, 6), color: trunk, at: [0, 0.35, 0] },
      { geo: ico(0.5, 0), color: 0x4f7a2c, at: [0, 1.0, 0] },
      { geo: ico(0.36, 0), color: 0x5d8a33, at: [0.22, 1.25, 0.1] },
      { geo: ico(0.32, 0), color: 0x46702a, at: [-0.2, 1.15, -0.15] },
    ]),
    // Ель
    assemble([
      { geo: cyl(0.06, 0.09, 0.5, 5), color: trunk, at: [0, 0.25, 0] },
      { geo: cone(0.5, 0.9, 7), color: 0x2f5a32, at: [0, 0.85, 0] },
      { geo: cone(0.38, 0.75, 7), color: 0x346638, at: [0, 1.3, 0] },
      { geo: cone(0.22, 0.5, 7), color: 0x3a6e3c, at: [0, 1.7, 0] },
    ]),
    // Берёза/тополь: высокая узкая крона
    assemble([
      { geo: cyl(0.05, 0.08, 0.9, 5), color: 0xd8d2c2, at: [0, 0.45, 0] },
      { geo: ico(0.38, 0), color: 0x6c9a3a, at: [0, 1.25, 0], scale: [0.85, 1.5, 0.85] },
    ]),
  ];
}

function rockModels(): {
  stone: THREE.BufferGeometry;
  iron: THREE.BufferGeometry;
  boulder: THREE.BufferGeometry;
} {
  return {
    stone: assemble([
      { geo: dodeca(0.45), color: 0xb9b4a8, at: [0, 0.25, 0], scale: [1, 0.8, 1.1] },
      { geo: dodeca(0.3), color: 0xa8a396, at: [0.35, 0.18, 0.2] },
      { geo: dodeca(0.25), color: 0xc7c2b6, at: [-0.3, 0.15, -0.25] },
    ]),
    iron: assemble([
      { geo: dodeca(0.42), color: 0x5e4a44, at: [0, 0.22, 0], scale: [1.1, 0.75, 1] },
      { geo: dodeca(0.26), color: 0x8a4f35, at: [0.3, 0.15, -0.2] },
      { geo: dodeca(0.22), color: 0x4f3f3a, at: [-0.28, 0.12, 0.25] },
    ]),
    boulder: assemble([{ geo: dodeca(0.5), color: 0x7c776c, at: [0, 0.2, 0], scale: [1.2, 0.8, 1] }]),
  };
}

interface Batch {
  geo: THREE.BufferGeometry;
  items: { x: number; y: number; z: number; rot: number; s: number; tint: number }[];
}

/** Деревья, камни и мосты, сгруппированные по чанкам (у каждого чанка свои InstancedMesh) */
export function buildProps(m: GameMap): THREE.Group {
  const group = new THREE.Group();
  group.name = 'props';
  const trees = treeModels(m.climate);
  const rocks = rockModels();
  const mat = modelMaterial();
  const chunks = Math.ceil(m.size / CHUNK);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let cy = 0; cy < chunks; cy++)
    for (let cx = 0; cx < chunks; cx++) {
      const batches: Batch[] = [...trees, rocks.stone, rocks.iron, rocks.boulder].map((geo) => ({
        geo,
        items: [],
      }));
      const stoneB = batches[trees.length]!;
      const ironB = batches[trees.length + 1]!;
      const boulderB = batches[trees.length + 2]!;
      for (let y = cy * CHUNK; y < Math.min(m.size, (cy + 1) * CHUNK); y++)
        for (let x = cx * CHUNK; x < Math.min(m.size, (cx + 1) * CHUNK); x++) {
          const i = y * m.size + x;
          const n = m.trees[i]!;
          for (let k = 0; k < n; k++) {
            const jx = hash2(11 + k, x, y);
            const jy = hash2(23 + k, x, y);
            const px = x + 0.15 + jx * 0.7;
            const pz = y + 0.15 + jy * 0.7;
            const kind = Math.floor(hash2(31 + k, x, y) * trees.length);
            batches[kind]!.items.push({
              x: px,
              y: toWorld(groundAt(m, Math.round(px * FX), Math.round(pz * FX))),
              z: pz,
              rot: jx * 6.28,
              s: 0.75 + jy * 0.6,
              tint: 0.85 + hash2(41 + k, x, y) * 0.3,
            });
          }
          const d = m.deposit[i];
          const t = m.terrain[i];
          if (d || (t === T.rock && hash2(51, x, y) < 0.18)) {
            const b = d === DEPOSIT.stone ? stoneB : d === DEPOSIT.iron ? ironB : boulderB;
            b.items.push({
              x: x + 0.5,
              y: toWorld(groundAt(m, x * FX + FX / 2, y * FX + FX / 2)) - 0.05,
              z: y + 0.5,
              rot: hash2(52, x, y) * 6.28,
              s: 0.85 + hash2(53, x, y) * 0.4,
              tint: 0.9 + hash2(54, x, y) * 0.2,
            });
          }
        }
      for (const b of batches) {
        if (!b.items.length) continue;
        const inst = new THREE.InstancedMesh(b.geo, mat, b.items.length);
        b.items.forEach((it, k) => {
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.rot, 0);
          dummy.scale.setScalar(it.s);
          dummy.updateMatrix();
          inst.setMatrixAt(k, dummy.matrix);
          inst.setColorAt(k, color.setScalar(it.tint));
        });
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.computeBoundingSphere();
        group.add(inst);
      }
    }
  group.add(buildBridges(m));
  return group;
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
