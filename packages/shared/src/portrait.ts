import { cyrb53 } from './core/hash';

/**
 * Процедурный портрет правителя: силуэт по плечи с головным убором. Чистая функция → SVG-строка,
 * без чужих изображений. Это условный «медальон», а не попытка изобразить реальное лицо.
 */
export type Headgear = 'crown' | 'laurel' | 'turban' | 'helmet' | 'cap' | 'veil' | 'kabuto' | 'bicorne';

/** Головной убор подбирается по державе и эпохе пика; можно задать явно. */
const HEADGEAR_BY_CIV: Record<string, Headgear> = {
  rome: 'laurel',
  macedon: 'laurel',
  persia: 'crown',
  carthage: 'helmet',
  egypt: 'crown',
  china: 'cap',
  timurids: 'turban',
  ottomans: 'turban',
  mughals: 'turban',
  caliphate: 'turban',
  mongols: 'cap',
  japan: 'kabuto',
  france: 'bicorne',
  prussia: 'bicorne',
  nords: 'helmet',
  venice: 'cap',
};

/** Правительницы (для силуэта). Новую правительницу добавьте сюда. */
export const FEMALE_LEADERS: ReadonlySet<string> = new Set(['isabella', 'elizabeth1']);

const SKIN = ['#e8c39e', '#d7a878', '#c08a5a', '#a26c43', '#8a5a36'];
const HAIR = ['#2b1d14', '#4a3020', '#6b4a2a', '#8c6a3c', '#b9b2a6'];

export function headgearFor(civId: string, leaderId: string, female = false): Headgear {
  if (female) return civId === 'mughals' || civId === 'caliphate' ? 'veil' : 'crown';
  return HEADGEAR_BY_CIV[civId] ?? (cyrb53(leaderId) % 3 === 0 ? 'helmet' : 'crown');
}

function headgearSvg(h: Headgear, color: string): string {
  const gold = '#d9a920';
  switch (h) {
    case 'crown':
      return `<path d="M30 30 L33 18 L40 26 L50 14 L60 26 L67 18 L70 30 Z" fill="${gold}" stroke="#6b4a10" stroke-width="1"/>`;
    case 'laurel':
      return `<path d="M30 34 Q50 16 70 34" fill="none" stroke="#3e7a32" stroke-width="5" stroke-dasharray="4 2"/>`;
    case 'turban':
      return `<ellipse cx="50" cy="26" rx="22" ry="13" fill="#f1ead8" stroke="${color}" stroke-width="2"/><circle cx="50" cy="20" r="3" fill="${color}"/>`;
    case 'helmet':
      return `<path d="M28 36 Q28 12 50 12 Q72 12 72 36 Z" fill="#8d8f93" stroke="#4a4c50" stroke-width="1.5"/><rect x="48" y="30" width="4" height="14" fill="#6d6f73"/>`;
    case 'cap':
      return `<path d="M29 30 Q50 8 71 30 Z" fill="${color}" stroke="#222" stroke-width="1"/>`;
    case 'veil':
      return `<path d="M26 40 Q26 10 50 10 Q74 10 74 40 L80 80 L20 80 Z" fill="${color}" opacity="0.9"/>`;
    case 'kabuto':
      return `<path d="M26 34 Q26 14 50 14 Q74 14 74 34 Z" fill="#2b2b2b"/><path d="M40 16 L34 4 M60 16 L66 4" stroke="${gold}" stroke-width="3"/>`;
    case 'bicorne':
      return `<path d="M22 30 Q50 6 78 30 Q50 22 22 30 Z" fill="#1f1b1a"/><circle cx="50" cy="22" r="3" fill="${color}"/>`;
  }
}

export function portraitSvg(opts: { civId: string; leaderId: string; color: string; uid: string }): string {
  const { civId, leaderId, color, uid } = opts;
  const female = FEMALE_LEADERS.has(leaderId);
  const h = cyrb53(leaderId);
  const skin = SKIN[h % SKIN.length]!;
  const hair = HAIR[(h >> 3) % HAIR.length]!;
  const gear = headgearFor(civId, leaderId, female);
  const beard = !female && (h >> 6) % 2 === 0;
  const bg = `pb${uid}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img"><defs><radialGradient id="${bg}" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#f6ecd2"/><stop offset="1" stop-color="#cbb487"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(#${bg})" stroke="#5a4128" stroke-width="3"/><path d="M18 96 Q20 66 50 64 Q80 66 82 96 Z" fill="${color}" stroke="#2a1d10" stroke-width="1"/><path d="M42 64 L50 74 L58 64" fill="none" stroke="#d9a920" stroke-width="2"/><rect x="44" y="52" width="12" height="12" fill="${skin}"/><ellipse cx="50" cy="40" rx="15" ry="18" fill="${skin}" stroke="#5a3a22" stroke-width="0.8"/>${female ? `<path d="M34 40 Q34 20 50 20 Q66 20 66 40 L68 58 L62 50 L62 36 Q50 28 38 36 L38 50 L32 58 Z" fill="${hair}"/>` : `<path d="M35 36 Q36 22 50 22 Q64 22 65 36 Q58 28 50 28 Q42 28 35 36 Z" fill="${hair}"/>`}${beard ? `<path d="M37 44 Q38 60 50 62 Q62 60 63 44 Q58 54 50 54 Q42 54 37 44 Z" fill="${hair}"/>` : ''}<circle cx="44" cy="40" r="1.6" fill="#2a1d10"/><circle cx="56" cy="40" r="1.6" fill="#2a1d10"/>${headgearSvg(gear, color)}</svg>`;
}
