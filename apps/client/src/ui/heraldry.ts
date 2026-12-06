import { createRng, nextInt, pick, type RngState } from '@ck/shared';

/** Геральдические тинктуры. Правило: металл не кладётся на металл, цвет — на цвет. */
const METALS = ['#d9a920', '#efeadb'] as const;
const COLOURS = ['#a8201a', '#1f4e9c', '#2e6b30', '#1f1b1a', '#5e2a84'] as const;

const DIVISIONS = [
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
const CHARGES = ['none', 'mullet', 'roundel', 'crescent', 'crown', 'tower', 'crossPattee', 'key'] as const;

export type Division = (typeof DIVISIONS)[number];
export type Charge = (typeof CHARGES)[number];

export interface CoatOfArms {
  field: string;
  second: string;
  division: Division;
  charge: Charge;
  chargeTincture: string;
}

function metalOrColour(rng: RngState, metal: boolean): string {
  return metal ? pick(rng, METALS) : pick(rng, COLOURS);
}

/** Детерминированный герб по строке-зерну (имя королевства, игрока и т.п.). */
export function generateArms(seed: string): CoatOfArms {
  const rng = createRng('arms:' + seed);
  const fieldIsMetal = nextInt(rng, 3) === 0;
  const field = metalOrColour(rng, fieldIsMetal);
  const second = metalOrColour(rng, !fieldIsMetal);
  const division = pick(rng, DIVISIONS);
  const charge = pick(rng, CHARGES);
  // Фигура контрастирует с полем: если поле — цвет, фигура — металл.
  const chargeTincture = metalOrColour(rng, !fieldIsMetal);
  return {
    field,
    second,
    division,
    charge,
    chargeTincture:
      chargeTincture === second && division !== 'plain' ? metalOrColour(rng, !fieldIsMetal) : chargeTincture,
  };
}

const SHIELD = 'M10 8 H90 V48 C90 78 70 94 50 102 C30 94 10 78 10 48 Z';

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

function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.42;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return pts.join(' ');
}

function chargeSvg(ch: Charge, c: string): string {
  const stroke = `stroke="#2a1d10" stroke-width="1.2"`;
  switch (ch) {
    case 'none':
      return '';
    case 'mullet':
      return `<polygon points="${star(50, 52, 18)}" fill="${c}" ${stroke}/>`;
    case 'roundel':
      return `<circle cx="50" cy="52" r="15" fill="${c}" ${stroke}/>`;
    case 'crescent':
      return `<path d="M36 44 A16 16 0 1 0 64 44 A12 12 0 1 1 36 44 Z" fill="${c}" ${stroke}/>`;
    case 'crown':
      return `<path d="M32 62 L30 40 L40 50 L50 36 L60 50 L70 40 L68 62 Z" fill="${c}" ${stroke}/>`;
    case 'tower':
      return `<path d="M38 70 V44 H35 V36 H41 V40 H47 V36 H53 V40 H59 V36 H65 V44 H62 V70 Z M46 70 V60 A4 4 0 0 1 54 60 V70 Z" fill="${c}" ${stroke} fill-rule="evenodd"/>`;
    case 'crossPattee':
      return `<path d="M44 34 H56 L53 48 L67 45 V57 L53 54 L56 70 H44 L47 54 L33 57 V45 L47 48 Z" fill="${c}" ${stroke}/>`;
    case 'key':
      return `<path d="M50 32 A8 8 0 1 1 49.9 32 Z M47 46 H53 V68 H59 V72 H53 V75 H47 Z" fill="${c}" ${stroke}/>`;
  }
}

/** SVG-разметка герба. Заменяется на картинку, если появятся настоящие ассеты. */
export function armsToSvg(arms: CoatOfArms, uid: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 110">
<defs><clipPath id="sh-${uid}"><path d="${SHIELD}"/></clipPath>
<linearGradient id="gl-${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<g clip-path="url(#sh-${uid})"><rect width="100" height="110" fill="${arms.field}"/>${divisionSvg(arms.division, arms.second)}${chargeSvg(arms.charge, arms.chargeTincture)}<rect width="100" height="110" fill="url(#gl-${uid})"/></g>
<path d="${SHIELD}" fill="none" stroke="#3a2812" stroke-width="3"/></svg>`;
}
