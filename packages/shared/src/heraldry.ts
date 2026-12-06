import { createRng, nextInt, pick, type RngState } from './core/rng';

/**
 * Процедурная геральдика: описание герба → SVG-строка. Чистая функция без DOM —
 * используется и игрой, и сайтом. Заменяется картинками, если появятся настоящие ассеты.
 */

/** Тинктуры. Правило: металл не кладётся на металл, цвет — на цвет. */
export const TINCTURES = {
  or: '#d9a920',
  argent: '#efeadb',
  gules: '#a8201a',
  azure: '#1f4e9c',
  vert: '#2e6b30',
  sable: '#1f1b1a',
  purpure: '#5e2a84',
} as const;
export type Tincture = keyof typeof TINCTURES;

const METALS: readonly Tincture[] = ['or', 'argent'];
const COLOURS: readonly Tincture[] = ['gules', 'azure', 'vert', 'sable', 'purpure'];

export const DIVISIONS = [
  'plain',
  'perPale',
  'perFess',
  'perBend',
  'quarterly',
  'chevron',
  'cross',
  'saltire',
  'chief',
  'bend',
  'pale',
  'fess',
] as const;
export const CHARGES = [
  'none',
  'mullet',
  'roundel',
  'crescent',
  'crown',
  'tower',
  'crossPattee',
  'key',
  'sun',
  'ship',
  'bow',
  'horse',
  'book',
  'axe',
] as const;

export type Division = (typeof DIVISIONS)[number];
export type Charge = (typeof CHARGES)[number];

export interface CoatOfArms {
  field: Tincture;
  second: Tincture;
  division: Division;
  charge: Charge;
  chargeTincture: Tincture;
}

/** Детерминированный случайный герб по строке-зерну (для игроков, вольных городов и т.п.). */
export function generateArms(seed: string): CoatOfArms {
  const rng: RngState = createRng('arms:' + seed);
  const fieldIsMetal = nextInt(rng, 3) === 0;
  const field = pick(rng, fieldIsMetal ? METALS : COLOURS);
  const second = pick(rng, fieldIsMetal ? COLOURS : METALS);
  const division = pick(rng, DIVISIONS);
  const charge = pick(rng, CHARGES.slice(0, 8));
  let chargeTincture = pick(rng, fieldIsMetal ? COLOURS : METALS);
  if (chargeTincture === second && division !== 'plain')
    chargeTincture = pick(rng, fieldIsMetal ? COLOURS : METALS);
  return { field, second, division, charge, chargeTincture };
}

const SHIELD = 'M10 8 H90 V48 C90 78 70 94 50 102 C30 94 10 78 10 48 Z';

/** Единичная пятиконечная звезда (вершины заранее посчитаны — без тригонометрии). */
const STAR: readonly (readonly [number, number])[] = [
  [0, -1],
  [0.2469, -0.3398],
  [0.9511, -0.309],
  [0.3994, 0.1298],
  [0.5878, 0.809],
  [0, 0.42],
  [-0.5878, 0.809],
  [-0.3994, 0.1298],
  [-0.9511, -0.309],
  [-0.2469, -0.3398],
];

function star(cx: number, cy: number, r: number): string {
  return STAR.map(([x, y]) => `${(cx + x * r).toFixed(1)},${(cy + y * r).toFixed(1)}`).join(' ');
}

function divisionSvg(d: Division, c: string): string {
  switch (d) {
    case 'plain':
      return '';
    case 'perPale':
      return `<rect x="50" y="0" width="50" height="110" fill="${c}"/>`;
    case 'perFess':
      return `<rect x="0" y="52" width="100" height="60" fill="${c}"/>`;
    case 'perBend':
      return `<polygon points="10,8 90,8 90,104" fill="${c}"/>`;
    case 'quarterly':
      return `<rect x="50" y="0" width="50" height="52" fill="${c}"/><rect x="0" y="52" width="50" height="60" fill="${c}"/>`;
    case 'chevron':
      return `<polygon points="10,80 50,36 90,80 90,98 50,54 10,98" fill="${c}"/>`;
    case 'cross':
      return `<rect x="42" y="0" width="16" height="110" fill="${c}"/><rect x="0" y="40" width="100" height="16" fill="${c}"/>`;
    case 'saltire':
      return `<polygon points="10,8 22,8 90,92 90,104 78,104 10,20" fill="${c}"/><polygon points="90,8 78,8 10,92 10,104 22,104 90,20" fill="${c}"/>`;
    case 'chief':
      return `<rect x="0" y="0" width="100" height="32" fill="${c}"/>`;
    case 'bend':
      return `<polygon points="10,8 26,8 90,80 90,98" fill="${c}"/>`;
    case 'pale':
      return `<rect x="38" y="0" width="24" height="110" fill="${c}"/>`;
    case 'fess':
      return `<rect x="0" y="40" width="100" height="22" fill="${c}"/>`;
  }
}

function chargeSvg(ch: Charge, c: string): string {
  const s = `stroke="#2a1d10" stroke-width="1.2"`;
  switch (ch) {
    case 'none':
      return '';
    case 'mullet':
      return `<polygon points="${star(50, 52, 18)}" fill="${c}" ${s}/>`;
    case 'roundel':
      return `<circle cx="50" cy="52" r="15" fill="${c}" ${s}/>`;
    case 'crescent':
      return `<path d="M36 44 A16 16 0 1 0 64 44 A12 12 0 1 1 36 44 Z" fill="${c}" ${s}/>`;
    case 'crown':
      return `<path d="M32 62 L30 40 L40 50 L50 36 L60 50 L70 40 L68 62 Z" fill="${c}" ${s}/>`;
    case 'tower':
      return `<path d="M38 70 V44 H35 V36 H41 V40 H47 V36 H53 V40 H59 V36 H65 V44 H62 V70 Z M46 70 V60 A4 4 0 0 1 54 60 V70 Z" fill="${c}" ${s} fill-rule="evenodd"/>`;
    case 'crossPattee':
      return `<path d="M44 34 H56 L53 48 L67 45 V57 L53 54 L56 70 H44 L47 54 L33 57 V45 L47 48 Z" fill="${c}" ${s}/>`;
    case 'key':
      return `<path d="M50 32 A8 8 0 1 1 49.9 32 Z M47 46 H53 V68 H59 V72 H53 V75 H47 Z" fill="${c}" ${s}/>`;
    case 'sun':
      return `<polygon points="${star(50, 52, 22)}" fill="${c}" ${s}/><circle cx="50" cy="52" r="9" fill="${c}" ${s}/>`;
    case 'ship':
      return `<path d="M28 60 H72 L64 72 H36 Z M49 58 V30 L66 54 H49" fill="${c}" ${s}/>`;
    case 'bow':
      return `<path d="M40 30 Q66 52 40 74" fill="none" stroke="${c}" stroke-width="5"/><path d="M40 30 V74 M36 52 H66 M66 52 L60 48 M66 52 L60 56" stroke="${c}" stroke-width="2" fill="none"/>`;
    case 'horse':
      return `<path d="M34 74 L40 56 Q38 44 48 36 L52 30 L56 36 Q66 38 68 48 L62 50 L58 46 L56 56 L62 74 H56 L50 60 L44 74 Z" fill="${c}" ${s}/>`;
    case 'book':
      return `<path d="M30 40 Q40 36 50 42 Q60 36 70 40 V68 Q60 64 50 70 Q40 64 30 68 Z M50 42 V70" fill="${c}" ${s}/>`;
    case 'axe':
      return `<path d="M48 30 H52 V76 H48 Z M52 34 Q70 38 68 54 Q62 48 52 50 Z" fill="${c}" ${s}/>`;
  }
}

/** SVG-разметка герба. uid нужен, чтобы id clipPath не конфликтовали на одной странице. */
export function armsToSvg(arms: CoatOfArms, uid: string, title?: string): string {
  const f = TINCTURES[arms.field];
  const sec = TINCTURES[arms.second];
  const ch = TINCTURES[arms.chargeTincture];
  const t = title ? `<title>${title.replace(/[<&>"]/g, '')}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 110"${title ? ' role="img"' : ' aria-hidden="true"'}>${t}<defs><clipPath id="sh-${uid}"><path d="${SHIELD}"/></clipPath><linearGradient id="gl-${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><g clip-path="url(#sh-${uid})"><rect width="100" height="110" fill="${f}"/>${divisionSvg(arms.division, sec)}${chargeSvg(arms.charge, ch)}<rect width="100" height="110" fill="url(#gl-${uid})"/></g><path d="${SHIELD}" fill="none" stroke="#3a2812" stroke-width="3"/></svg>`;
}

/** Герб игры — основа иконок приложения, favicon и OG-картинок. */
export const GAME_ARMS: CoatOfArms = {
  field: 'gules',
  second: 'or',
  division: 'chief',
  charge: 'crown',
  chargeTincture: 'or',
};

/** Квадратная иконка приложения: герб на пергаментном круге с восковой каймой. */
export function appIconSvg(size: number, padding = 0.1): string {
  const pad = size * padding;
  const w = size - pad * 2;
  const inner = armsToSvg(GAME_ARMS, 'icon').replace(
    '<svg ',
    `<svg x="${pad + w * 0.1}" y="${pad + w * 0.05}" width="${w * 0.8}" height="${w * 0.88}" `,
  );
  const c = size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${c}" cy="${c}" r="${c}" fill="#f1e3c2"/><circle cx="${c}" cy="${c}" r="${c - size * 0.025}" fill="none" stroke="#8e1b1b" stroke-width="${size * 0.03}"/>${inner}</svg>`;
}
