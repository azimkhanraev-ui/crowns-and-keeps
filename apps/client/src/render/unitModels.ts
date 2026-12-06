import * as THREE from 'three';
import { assemble, box, cone, cyl, type Part } from './geom';

/**
 * Процедурные модели бойцов. Каждый боец — набор частей; часть крепится к суставу (бедро,
 * плечо, корпус) и поворачивается анимацией. Вперёд — ось +X, вверх — +Y, тайл = 1.
 * Цвет команды: части с team=true рисуются белыми и окрашиваются цветом игрока (instanceColor).
 */
export type Joint =
  'root' | 'legL' | 'legR' | 'armL' | 'armR' | 'head' | 'hlegFL' | 'hlegFR' | 'hlegBL' | 'hlegBR';

export interface ModelPart {
  key: string;
  joint: Joint;
  /** Положение сустава относительно корня */
  pivot: [number, number, number];
  team?: boolean;
  /** Мелкая деталь — не рисуется издалека */
  detail?: boolean;
}

export interface UnitModel {
  parts: ModelPart[];
  scale: number;
  mounted: boolean;
}

const SKIN = 0xd9a77f;
const CLOTH = 0x6b5338;
const LEATHER = 0x5a3d22;
const STEEL = 0xa9adb3;
const DARK_STEEL = 0x6c7077;
const WOOD = 0x7a5530;
const GOLD = 0xd6a21e;
const WHITE = 0xffffff;

/** Капсула вдоль оси Y (плавные конечности) */
const cap = (r: number, len: number, seg = 8) => new THREE.CapsuleGeometry(r, len, 3, seg);
/** Полусфера (шлемы) */
const dome = (r: number) => new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
/** Открытый цилиндр-сегмент (плащ): θ от +Z к +X, спина — −X */
const arc = (rt: number, rb: number, h: number, start: number, len: number) =>
  new THREE.CylinderGeometry(rt, rb, h, 10, 1, true, start, len);
const SM = (r: number, w = 12, hh = 9) => new THREE.SphereGeometry(r, w, hh);
/** Торс: сужается к поясу, шире в плечах (ось Z — в стороны) */
const chest = (rt: number, rb: number, h: number) => {
  const g = new THREE.CylinderGeometry(rt, rb, h, 12, 2);
  g.scale(0.78, 1, 1.15);
  return g;
};

/** Геометрии частей; у каждой начало координат — в суставе. Нормали гладкие */
export function partGeometries(): Record<string, THREE.BufferGeometry> {
  const g: Record<string, Part[]> = {
    // Нога: бедро и голень одной капсулой, сапог
    leg: [
      { geo: cap(0.058, 0.28), color: CLOTH, at: [0, -0.2, 0] },
      { geo: cap(0.05, 0.08), color: LEATHER, at: [0.03, -0.4, 0], rot: [0, 0, Math.PI / 2] },
    ],
    legArmored: [
      { geo: cap(0.062, 0.28), color: DARK_STEEL, at: [0, -0.2, 0] },
      { geo: SM(0.05, 8, 6), color: STEEL, at: [0.04, -0.2, 0] },
      { geo: cap(0.053, 0.08), color: LEATHER, at: [0.03, -0.4, 0], rot: [0, 0, Math.PI / 2] },
    ],
    legRider: [
      { geo: cap(0.06, 0.18), color: DARK_STEEL, at: [0.11, -0.03, 0], rot: [0, 0, Math.PI / 2] },
      { geo: cap(0.055, 0.18), color: DARK_STEEL, at: [0.22, -0.17, 0] },
      { geo: cap(0.05, 0.07), color: LEATHER, at: [0.25, -0.31, 0], rot: [0, 0, Math.PI / 2] },
    ],
    // Туника (окрашивается цветом игрока): грудь и подол-табард ниже пояса
    torso: [
      { geo: chest(0.15, 0.12, 0.34), color: WHITE, at: [0, 0.18, 0] },
      {
        geo: new THREE.CylinderGeometry(0.13, 0.17, 0.18, 12, 1, true),
        color: WHITE,
        at: [0, -0.05, 0],
        scale: [0.8, 1, 1.1],
      },
    ],
    torsoTrim: [
      {
        geo: new THREE.CylinderGeometry(0.128, 0.128, 0.045, 12),
        color: LEATHER,
        at: [0, 0.03, 0],
        scale: [0.8, 1, 1.15],
      },
      { geo: SM(0.025, 6, 4), color: GOLD, at: [0.105, 0.03, 0] },
    ],
    torsoMail: [
      { geo: chest(0.16, 0.13, 0.36), color: WHITE, at: [0, 0.19, 0] },
      {
        geo: new THREE.CylinderGeometry(0.14, 0.18, 0.2, 12, 1, true),
        color: WHITE,
        at: [0, -0.06, 0],
        scale: [0.8, 1, 1.1],
      },
    ],
    torsoMailTrim: [
      // Наплечники и кольчужный ворот
      { geo: SM(0.075, 10, 6), color: STEEL, at: [0, 0.33, 0.16], scale: [1, 0.7, 1] },
      { geo: SM(0.075, 10, 6), color: STEEL, at: [0, 0.33, -0.16], scale: [1, 0.7, 1] },
      { geo: new THREE.CylinderGeometry(0.09, 0.13, 0.08, 12), color: STEEL, at: [0, 0.37, 0] },
      {
        geo: new THREE.CylinderGeometry(0.135, 0.135, 0.045, 12),
        color: LEATHER,
        at: [0, 0.03, 0],
        scale: [0.8, 1, 1.15],
      },
    ],
    torsoKing: [
      { geo: chest(0.165, 0.135, 0.37), color: WHITE, at: [0, 0.19, 0] },
      {
        geo: new THREE.CylinderGeometry(0.145, 0.2, 0.24, 12, 1, true),
        color: WHITE,
        at: [0, -0.07, 0],
        scale: [0.8, 1, 1.1],
      },
    ],
    torsoKingTrim: [
      {
        geo: new THREE.TorusGeometry(0.11, 0.025, 6, 14),
        color: GOLD,
        at: [0, 0.37, 0],
        rot: [Math.PI / 2, 0, 0],
      },
      {
        geo: new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12),
        color: LEATHER,
        at: [0, 0.03, 0],
        scale: [0.8, 1, 1.15],
      },
      { geo: SM(0.035, 8, 6), color: GOLD, at: [0.11, 0.03, 0] },
      // Плащ: дуга за спиной, расширяется книзу
      { geo: arc(0.17, 0.27, 0.62, Math.PI * 1.5 - 1.1, 2.2), color: 0xb02a2a, at: [0, 0.07, 0] },
      { geo: SM(0.07, 10, 6), color: 0xe8e2d0, at: [0, 0.35, 0.15], scale: [1, 0.6, 1] },
      { geo: SM(0.07, 10, 6), color: 0xe8e2d0, at: [0, 0.35, -0.15], scale: [1, 0.6, 1] },
    ],
    // Голова: шея, голова, нос, борода
    head: [
      { geo: new THREE.CylinderGeometry(0.045, 0.05, 0.06, 8), color: SKIN, at: [0, 0.01, 0] },
      { geo: SM(0.095), color: SKIN, at: [0, 0.11, 0], scale: [1, 1.08, 0.95] },
      { geo: cone(0.022, 0.05, 6), color: 0xc8916a, at: [0.1, 0.1, 0], rot: [0, 0, -Math.PI / 2] },
      { geo: SM(0.06, 8, 6), color: 0x5a3b22, at: [0.05, 0.04, 0], scale: [0.8, 1, 1.1] },
    ],
    helmKettle: [
      { geo: dome(0.108), color: STEEL, at: [0, 0.13, 0] },
      { geo: new THREE.CylinderGeometry(0.19, 0.17, 0.02, 16), color: STEEL, at: [0, 0.13, 0] },
    ],
    helmCone: [
      { geo: cone(0.112, 0.2, 14), color: STEEL, at: [0, 0.25, 0] },
      { geo: new THREE.CylinderGeometry(0.112, 0.105, 0.05, 14), color: DARK_STEEL, at: [0, 0.135, 0] },
      { geo: box(0.02, 0.09, 0.02), color: STEEL, at: [0.1, 0.1, 0] },
    ],
    helmGreat: [
      { geo: new THREE.CylinderGeometry(0.112, 0.118, 0.2, 14), color: STEEL, at: [0, 0.12, 0] },
      { geo: dome(0.112), color: STEEL, at: [0, 0.22, 0], scale: [1, 0.5, 1] },
      { geo: box(0.02, 0.018, 0.17), color: 0x1d1a18, at: [0.112, 0.14, 0] },
      { geo: box(0.02, 0.1, 0.012), color: 0xd6a21e, at: [0.115, 0.08, 0] },
    ],
    helmCap: [
      { geo: dome(0.105), color: 0x4a6a3a, at: [0, 0.12, 0] },
      { geo: new THREE.CylinderGeometry(0.12, 0.12, 0.03, 14), color: 0x3c5a2e, at: [0, 0.13, 0] },
      { geo: cone(0.012, 0.18, 4), color: 0xd8c27a, at: [-0.05, 0.2, 0.08], rot: [0.5, 0, 0.6] },
    ],
    crown: [
      { geo: new THREE.CylinderGeometry(0.105, 0.1, 0.07, 16, 1, true), color: GOLD, at: [0, 0.2, 0] },
      {
        geo: new THREE.TorusGeometry(0.103, 0.012, 6, 16),
        color: GOLD,
        at: [0, 0.165, 0],
        rot: [Math.PI / 2, 0, 0],
      },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({
        geo: cone(0.022, 0.07, 5),
        color: GOLD,
        at: [Math.cos((i * Math.PI) / 3) * 0.1, 0.27, Math.sin((i * Math.PI) / 3) * 0.1] as [
          number,
          number,
          number,
        ],
      })),
      { geo: SM(0.018, 6, 4), color: 0xc0202a, at: [0.105, 0.2, 0] },
      { geo: SM(0.098, 10, 6), color: 0x6a4a2a, at: [0, 0.16, 0], scale: [1, 0.45, 1] },
    ],
    // Рука: плечо и предплечье одной капсулой, кисть
    arm: [
      { geo: SM(0.055, 8, 6), color: CLOTH, at: [0, -0.01, 0] },
      { geo: cap(0.042, 0.22), color: CLOTH, at: [0, -0.15, 0] },
      { geo: SM(0.04, 8, 6), color: SKIN, at: [0, -0.32, 0] },
    ],
    armMail: [
      { geo: SM(0.06, 8, 6), color: STEEL, at: [0, -0.01, 0] },
      { geo: cap(0.046, 0.22), color: STEEL, at: [0, -0.15, 0] },
      { geo: SM(0.044, 8, 6), color: LEATHER, at: [0, -0.32, 0] },
    ],
    spear: [
      { geo: cyl(0.014, 0.014, 1.5, 6), color: WOOD, at: [0.1, -0.32, 0], rot: [0, 0, Math.PI / 2 - 0.15] },
      { geo: cone(0.03, 0.16, 6), color: STEEL, at: [0.84, -0.21, 0], rot: [0, 0, -Math.PI / 2 - 0.15] },
    ],
    sword: [
      { geo: box(0.04, 0.025, 0.13), color: GOLD, at: [0.02, -0.34, 0] },
      { geo: box(0.035, 0.5, 0.012), color: 0xd5d8dc, at: [0.02, -0.6, 0] },
      { geo: SM(0.02, 6, 4), color: GOLD, at: [0.02, -0.26, 0] },
    ],
    bow: [
      {
        geo: new THREE.TorusGeometry(0.32, 0.013, 5, 14, Math.PI * 0.9),
        color: WOOD,
        at: [0.08, -0.3, 0],
        rot: [Math.PI / 2, 0, -Math.PI * 0.45],
      },
    ],
    crossbow: [
      { geo: box(0.4, 0.045, 0.045), color: WOOD, at: [0.16, -0.32, 0] },
      {
        geo: new THREE.TorusGeometry(0.17, 0.012, 4, 10, Math.PI * 0.7),
        color: DARK_STEEL,
        at: [0.33, -0.3, 0],
        rot: [-Math.PI / 2, 0, Math.PI * 0.15 + Math.PI / 2],
      },
    ],
    lance: [
      {
        geo: cyl(0.018, 0.028, 2.0, 7),
        color: 0xc9b07a,
        at: [0.6, -0.3, 0],
        rot: [0, 0, Math.PI / 2 - 0.05],
      },
      { geo: cone(0.04, 0.16, 7), color: STEEL, at: [1.6, -0.25, 0], rot: [0, 0, -Math.PI / 2] },
      { geo: cone(0.06, 0.12, 8), color: DARK_STEEL, at: [-0.15, -0.31, 0], rot: [0, 0, Math.PI / 2] },
    ],
    kingSword: [
      { geo: box(0.045, 0.03, 0.17), color: GOLD, at: [0.02, -0.34, 0] },
      { geo: box(0.04, 0.62, 0.014), color: 0xe8ebee, at: [0.02, -0.68, 0] },
      { geo: SM(0.025, 6, 4), color: GOLD, at: [0.02, -0.25, 0] },
    ],
    // Щиты: лицо — цвет игрока, умбон и обод — сталь
    shield: [
      {
        geo: new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18),
        color: WHITE,
        at: [0.08, -0.22, -0.07],
        rot: [Math.PI / 2, 0, 0],
      },
      { geo: SM(0.05, 10, 6), color: STEEL, at: [0.08, -0.22, -0.09], scale: [1, 1, 0.6] },
      { geo: new THREE.TorusGeometry(0.2, 0.012, 4, 18), color: DARK_STEEL, at: [0.08, -0.22, -0.07] },
    ],
    shieldKite: [
      {
        geo: new THREE.CylinderGeometry(0.17, 0.02, 0.5, 3, 1),
        color: WHITE,
        at: [0.08, -0.25, -0.07],
        rot: [0, Math.PI / 2, 0],
        scale: [1, 1, 0.12],
      },
      { geo: box(0.03, 0.1, 0.3), color: WHITE, at: [0.08, -0.02, -0.07] },
    ],
    quiver: [
      { geo: cyl(0.04, 0.05, 0.3, 8), color: LEATHER, at: [-0.12, 0.2, 0.08], rot: [0.3, 0, 0.2] },
      { geo: cone(0.04, 0.06, 6), color: 0xe8e2d0, at: [-0.15, 0.37, 0.12], rot: [0.3, 0, 0.2] },
    ],
    // Конь: корпус-капсула, грудь, шея, голова, уши, грива, хвост
    horse: [
      {
        geo: cap(0.17, 0.5, 12),
        color: 0x6e4a2e,
        at: [0, 0.68, 0],
        rot: [0, 0, Math.PI / 2],
        scale: [1, 1, 0.85],
      },
      { geo: SM(0.18, 12, 9), color: 0x6e4a2e, at: [0.3, 0.7, 0], scale: [1, 1, 0.8] },
      {
        geo: cap(0.09, 0.26, 10),
        color: 0x6e4a2e,
        at: [0.48, 0.92, 0],
        rot: [0, 0, -0.65],
        scale: [1, 1, 0.8],
      },
      {
        geo: new THREE.CylinderGeometry(0.05, 0.085, 0.3, 10),
        color: 0x6e4a2e,
        at: [0.66, 1.03, 0],
        rot: [0, 0, -1.9],
      },
      { geo: cone(0.025, 0.07, 4), color: 0x4a301c, at: [0.6, 1.16, 0.04] },
      { geo: cone(0.025, 0.07, 4), color: 0x4a301c, at: [0.6, 1.16, -0.04] },
      { geo: box(0.3, 0.07, 0.03), color: 0x2a1c12, at: [0.46, 1.02, 0], rot: [0, 0, -0.65] },
      { geo: cap(0.04, 0.3, 6), color: 0x2a1c12, at: [-0.5, 0.58, 0], rot: [0, 0, -0.5] },
      // Седло
      { geo: box(0.26, 0.05, 0.3), color: 0x5a3a20, at: [0.02, 0.86, 0] },
    ],
    horseCloth: [
      {
        geo: new THREE.CylinderGeometry(0.21, 0.25, 0.7, 14, 1, true, Math.PI * 0.12, Math.PI * 0.76),
        color: WHITE,
        at: [0, 0.62, 0],
        rot: [0, 0, Math.PI / 2],
        scale: [1, 1, 1.05],
      },
      {
        geo: new THREE.CylinderGeometry(0.21, 0.25, 0.7, 14, 1, true, Math.PI * 1.12, Math.PI * 0.76),
        color: WHITE,
        at: [0, 0.62, 0],
        rot: [0, 0, Math.PI / 2],
        scale: [1, 1, 1.05],
      },
    ],
    horseLeg: [
      { geo: cap(0.05, 0.36, 8), color: 0x5e3e26, at: [0, -0.24, 0] },
      { geo: new THREE.CylinderGeometry(0.045, 0.055, 0.06, 8), color: 0x2a1c12, at: [0, -0.5, 0] },
    ],
  };
  return Object.fromEntries(Object.entries(g).map(([k, parts]) => [k, assemble(parts, { smooth: true })]));
}

const HIP = 0.42;
const SHOULDER = 0.74;
/** Пешая фигура: ноги, корпус, руки, голова, шлем, оружие */
function foot(opts: {
  torso: string;
  leg: string;
  arm: string;
  helm?: string;
  weapon?: string;
  shield?: string;
  extra?: ModelPart[];
}): ModelPart[] {
  const p: ModelPart[] = [
    { key: opts.leg, joint: 'legL', pivot: [0, HIP, -0.07] },
    { key: opts.leg, joint: 'legR', pivot: [0, HIP, 0.07] },
    { key: opts.torso, joint: 'root', pivot: [0, HIP, 0], team: true },
    { key: opts.torso + 'Trim', joint: 'root', pivot: [0, HIP, 0] },
    { key: 'head', joint: 'head', pivot: [0, SHOULDER + 0.04, 0] },
    { key: opts.arm, joint: 'armL', pivot: [0, SHOULDER, -0.19] },
    { key: opts.arm, joint: 'armR', pivot: [0, SHOULDER, 0.19] },
  ];
  if (opts.helm) p.push({ key: opts.helm, joint: 'head', pivot: [0, SHOULDER + 0.04, 0], detail: true });
  if (opts.weapon) p.push({ key: opts.weapon, joint: 'armR', pivot: [0, SHOULDER, 0.19], detail: true });
  if (opts.shield)
    p.push({ key: opts.shield, joint: 'armL', pivot: [0, SHOULDER, -0.19], team: true, detail: true });
  return [...p, ...(opts.extra ?? [])];
}

const RIDE = 0.78;
export const UNIT_MODELS: Record<string, UnitModel> = {
  spearman: {
    scale: 1,
    mounted: false,
    parts: foot({
      torso: 'torso',
      leg: 'leg',
      arm: 'arm',
      helm: 'helmCone',
      weapon: 'spear',
      shield: 'shield',
    }),
  },
  swordsman: {
    scale: 1.03,
    mounted: false,
    parts: foot({
      torso: 'torsoMail',
      leg: 'legArmored',
      arm: 'armMail',
      helm: 'helmGreat',
      weapon: 'sword',
      shield: 'shieldKite',
    }),
  },
  archer: {
    scale: 0.98,
    mounted: false,
    parts: foot({
      torso: 'torso',
      leg: 'leg',
      arm: 'arm',
      helm: 'helmCap',
      weapon: 'bow',
      extra: [{ key: 'quiver', joint: 'root', pivot: [0, HIP, 0], detail: true }],
    }),
  },
  crossbowman: {
    scale: 1,
    mounted: false,
    parts: foot({ torso: 'torsoMail', leg: 'leg', arm: 'arm', helm: 'helmKettle', weapon: 'crossbow' }),
  },
  knight: {
    scale: 1.05,
    mounted: true,
    parts: [
      { key: 'horse', joint: 'root', pivot: [0, 0, 0] },
      { key: 'horseCloth', joint: 'root', pivot: [0, 0, 0], team: true, detail: true },
      { key: 'horseLeg', joint: 'hlegFL', pivot: [0.32, 0.56, 0.1] },
      { key: 'horseLeg', joint: 'hlegFR', pivot: [0.32, 0.56, -0.1] },
      { key: 'horseLeg', joint: 'hlegBL', pivot: [-0.32, 0.56, 0.1] },
      { key: 'horseLeg', joint: 'hlegBR', pivot: [-0.32, 0.56, -0.1] },
      { key: 'legRider', joint: 'root', pivot: [0, RIDE + 0.1, 0.12] },
      { key: 'legRider', joint: 'root', pivot: [0, RIDE + 0.1, -0.12] },
      { key: 'torsoMail', joint: 'root', pivot: [0, RIDE + 0.1, 0], team: true },
      { key: 'torsoMailTrim', joint: 'root', pivot: [0, RIDE + 0.1, 0] },
      { key: 'head', joint: 'head', pivot: [0, RIDE + 0.46, 0] },
      { key: 'helmGreat', joint: 'head', pivot: [0, RIDE + 0.46, 0], detail: true },
      { key: 'armMail', joint: 'armL', pivot: [0, RIDE + 0.42, -0.19] },
      { key: 'armMail', joint: 'armR', pivot: [0, RIDE + 0.42, 0.19] },
      { key: 'lance', joint: 'armR', pivot: [0, RIDE + 0.42, 0.19], detail: true },
      { key: 'shieldKite', joint: 'armL', pivot: [0, RIDE + 0.42, -0.19], team: true, detail: true },
    ],
  },
  king: {
    scale: 1.14,
    mounted: false,
    parts: foot({
      torso: 'torsoKing',
      leg: 'legArmored',
      arm: 'armMail',
      helm: 'crown',
      weapon: 'kingSword',
      shield: 'shield',
    }),
  },
  /** Король верхом (F) */
  kingMounted: {
    scale: 1.1,
    mounted: true,
    parts: [
      { key: 'horse', joint: 'root', pivot: [0, 0, 0] },
      { key: 'horseCloth', joint: 'root', pivot: [0, 0, 0], team: true },
      { key: 'horseLeg', joint: 'hlegFL', pivot: [0.32, 0.56, -0.1] },
      { key: 'horseLeg', joint: 'hlegFR', pivot: [0.32, 0.56, 0.1] },
      { key: 'horseLeg', joint: 'hlegBL', pivot: [-0.32, 0.56, -0.1] },
      { key: 'horseLeg', joint: 'hlegBR', pivot: [-0.32, 0.56, 0.1] },
      { key: 'legRider', joint: 'root', pivot: [0, RIDE + 0.1, -0.12] },
      { key: 'legRider', joint: 'root', pivot: [0, RIDE + 0.1, 0.12] },
      { key: 'torsoKing', joint: 'root', pivot: [0, RIDE + 0.1, 0], team: true },
      { key: 'torsoKingTrim', joint: 'root', pivot: [0, RIDE + 0.1, 0] },
      { key: 'head', joint: 'head', pivot: [0, RIDE + 0.48, 0] },
      { key: 'crown', joint: 'head', pivot: [0, RIDE + 0.48, 0], detail: true },
      { key: 'armMail', joint: 'armL', pivot: [0, RIDE + 0.44, -0.19] },
      { key: 'armMail', joint: 'armR', pivot: [0, RIDE + 0.44, 0.19] },
      { key: 'kingSword', joint: 'armR', pivot: [0, RIDE + 0.44, 0.19], detail: true },
    ],
  },
};
