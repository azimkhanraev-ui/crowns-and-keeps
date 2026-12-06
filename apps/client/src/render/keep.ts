import * as THREE from 'three';
import { assemble, box, cone, cyl, modelMaterial, type Part } from './geom';
import { triplanarMaterial } from './materials';
import { masonryTexture, shingleTexture } from './textures';

const STONE = 0xa7a196;
const STONE_DARK = 0x8c867b;
const ROOF = 0x5d3f2a;
const WOOD = 0x6e4c2c;

/** Зубцы по периметру квадратной площадки со стороной w на высоте y */
function merlons(w: number, y: number, color: number): Part[] {
  const out: Part[] = [];
  const n = Math.round(w / 0.5);
  for (let i = 0; i < n; i += 2) {
    const t = -w / 2 + (i + 0.5) * (w / n);
    out.push({ geo: box(0.22, 0.3, 0.22), color, at: [t, y, w / 2 - 0.11] });
    out.push({ geo: box(0.22, 0.3, 0.22), color, at: [t, y, -w / 2 + 0.11] });
    out.push({ geo: box(0.22, 0.3, 0.22), color, at: [w / 2 - 0.11, y, t] });
    out.push({ geo: box(0.22, 0.3, 0.22), color, at: [-w / 2 + 0.11, y, t] });
  }
  return out;
}

/** Крепость (Keep): квадратная каменная башня с угловыми башенками, зубцами и воротами.
 *  Части делятся на камень (кладка), крышу (черепица) и прочее (ворота, окна, древко) */
export function keepGeometry(): {
  stone: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  other: THREE.BufferGeometry;
} {
  const W = 3.4;
  const H = 4.2;
  const parts: Part[] = [
    // Цоколь и основной объём
    { geo: box(W + 0.3, 0.5, W + 0.3), color: STONE_DARK, at: [0, 0.25, 0] },
    { geo: box(W, H, W), color: STONE, at: [0, H / 2, 0] },
    // Поясок из камня
    { geo: box(W + 0.08, 0.14, W + 0.08), color: STONE_DARK, at: [0, H * 0.55, 0] },
    // Ворота с аркой и решёткой
    { geo: box(0.1, 1.2, 0.9), color: 0x2e2418, at: [W / 2 + 0.01, 0.85, 0] },
    {
      geo: cyl(0.45, 0.45, 0.1, 10),
      color: 0x2e2418,
      at: [W / 2 + 0.01, 1.45, 0],
      rot: [Math.PI / 2, 0, Math.PI / 2],
      scale: [1, 1, 1],
    },
    { geo: box(0.12, 0.08, 1.0), color: STONE_DARK, at: [W / 2 + 0.03, 1.95, 0] },
    // Окна-бойницы
    ...[-1, 1].flatMap((s) => [
      { geo: box(0.06, 0.45, 0.12), color: 0x1d1610, at: [W / 2 + 0.01, H * 0.72, s * 0.9] } as Part,
      { geo: box(0.12, 0.45, 0.06), color: 0x1d1610, at: [s * 0.9, H * 0.72, W / 2 + 0.01] } as Part,
      { geo: box(0.12, 0.45, 0.06), color: 0x1d1610, at: [s * 0.9, H * 0.72, -W / 2 - 0.01] } as Part,
    ]),
    ...merlons(W, H + 0.15, STONE),
  ];
  // Угловые круглые башенки с коническими крышами
  for (const [x, z] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const cx = (x * W) / 2;
    const cz = (z * W) / 2;
    parts.push({ geo: cyl(0.55, 0.62, H + 0.9, 10), color: STONE, at: [cx, (H + 0.9) / 2, cz] });
    parts.push({ geo: cyl(0.66, 0.66, 0.18, 10), color: STONE_DARK, at: [cx, H + 0.95, cz] });
    parts.push({ geo: cone(0.72, 1.1, 10), color: ROOF, at: [cx, H + 1.6, cz] });
  }
  // Флагшток
  parts.push({ geo: cyl(0.04, 0.04, 1.6, 5), color: WOOD, at: [0, H + 0.8, 0] });
  // Кладке и черепице цвет вершин — лишь оттенок поверх текстуры
  const stone = parts.filter((p) => p.color === STONE || p.color === STONE_DARK);
  const roof = parts.filter((p) => p.color === ROOF);
  const other = parts.filter((p) => !stone.includes(p) && !roof.includes(p));
  return {
    stone: assemble(stone.map((p) => ({ ...p, color: p.color === STONE ? 0xf2efe8 : 0xd2cec4 }))),
    roof: assemble(roof.map((p) => ({ ...p, color: 0xffffff }))),
    other: assemble(other),
  };
}

/** Флаг цвета игрока (отдельно, чтобы покрасить instanceColor) */
export function flagGeometry(): THREE.BufferGeometry {
  return assemble([{ geo: box(0.7, 0.45, 0.03), color: 0xffffff, at: [0.37, 0, 0] }]);
}

/** Шатёр лагеря: полосатый конус на шесте; полосы — цвет игрока */
export function tentGeometry(): { body: THREE.BufferGeometry; stripes: THREE.BufferGeometry } {
  return {
    body: assemble([
      { geo: cyl(0.75, 0.8, 0.7, 12), color: 0xe9e1cf, at: [0, 0.35, 0] },
      { geo: cone(0.95, 0.75, 12), color: 0xe9e1cf, at: [0, 1.05, 0] },
      { geo: box(0.05, 0.55, 0.4), color: 0x3a2a1a, at: [0.79, 0.3, 0] },
      { geo: cyl(0.03, 0.03, 0.4, 4), color: WOOD, at: [0, 1.55, 0] },
    ]),
    stripes: assemble([
      { geo: cyl(0.77, 0.82, 0.12, 12), color: 0xffffff, at: [0, 0.64, 0] },
      { geo: cone(0.18, 0.18, 8), color: 0xffffff, at: [0, 1.38, 0] },
    ]),
  };
}

export interface CampSpot {
  x: number;
  y: number;
  z: number;
  /** Угол к центру карты (радианы, в координатах мира) */
  face: number;
  color: number;
}

/** Крепости и лагеря всех игроков */
export function buildKeeps(spots: CampSpot[], ground: (x: number, z: number) => number): THREE.Group {
  const g = new THREE.Group();
  const mat = modelMaterial();
  const kg = keepGeometry();
  const stoneMat = triplanarMaterial(masonryTexture(), {
    scale: 0.42,
    space: 'object',
    bump: 2.2,
    flat: true,
  });
  const roofMat = triplanarMaterial(shingleTexture(), { scale: 1.1, space: 'object', bump: 1.5, flat: true });
  const keepParts = [
    new THREE.InstancedMesh(kg.stone, stoneMat, spots.length),
    new THREE.InstancedMesh(kg.roof, roofMat, spots.length),
    new THREE.InstancedMesh(kg.other, mat, spots.length),
  ];
  const flag = new THREE.InstancedMesh(flagGeometry(), mat, spots.length);
  flag.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(spots.length * 3), 3);
  const tent = tentGeometry();
  const perCamp = 4;
  const bodies = new THREE.InstancedMesh(tent.body, mat, spots.length * perCamp);
  const stripes = new THREE.InstancedMesh(tent.stripes, mat, spots.length * perCamp);
  stripes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(spots.length * perCamp * 3), 3);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -s.face);
    m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(1, 1, 1));
    for (const k of keepParts) k.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(s.x, s.y + 5.1, s.z), q, new THREE.Vector3(1, 1, 1));
    flag.setMatrixAt(i, m);
    flag.setColorAt(i, c.set(s.color));
    // Шатры сбоку от крепости
    for (let k = 0; k < perCamp; k++) {
      const side = k % 2 ? 1 : -1;
      const back = Math.floor(k / 2);
      const lx = -0.5 - back * 2.1;
      const lz = side * 4.2;
      const cos = Math.cos(-s.face);
      const sin = Math.sin(-s.face);
      const wx = s.x + lx * cos + lz * sin;
      const wz = s.z - lx * sin + lz * cos;
      m.compose(new THREE.Vector3(wx, ground(wx, wz), wz), q, new THREE.Vector3(1, 1, 1));
      bodies.setMatrixAt(i * perCamp + k, m);
      stripes.setMatrixAt(i * perCamp + k, m);
      stripes.setColorAt(i * perCamp + k, c.set(s.color));
    }
  });
  for (const mesh of [...keepParts, flag, bodies, stripes]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    g.add(mesh);
  }
  return g;
}
