import { signal } from '@preact/signals';

/** Действия, которые можно переназначить (раздел 7: «всё переназначаемо») */
export const ACTIONS = [
  'kingToggle',
  'kingToggleAlt',
  'forward',
  'back',
  'left',
  'right',
  'sprint',
  'dodge',
  'interact',
  'edict',
  'mount',
  'radial',
  'lockOn',
  'backToRts',
  'weapon1',
  'weapon2',
  'weapon3',
  'weapon4',
] as const;
export type Action = (typeof ACTIONS)[number];

export const DEFAULT_KEYS: Record<Action, string> = {
  kingToggle: 'F5',
  kingToggleAlt: 'KeyV',
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  dodge: 'Space',
  interact: 'KeyE',
  edict: 'KeyQ',
  mount: 'KeyF',
  radial: 'KeyR',
  lockOn: 'KeyT',
  backToRts: 'Tab',
  weapon1: 'Digit1',
  weapon2: 'Digit2',
  weapon3: 'Digit3',
  weapon4: 'Digit4',
};

export interface Controls {
  keys: Record<Action, string>;
  /** Чувствительность мыши в режиме короля */
  sensitivity: number;
  invertY: boolean;
  /** Поле зрения камеры короля, градусы */
  fov: number;
}

const KEY = 'ck.controls';

function load(): Controls {
  const def: Controls = { keys: { ...DEFAULT_KEYS }, sensitivity: 1, invertY: false, fov: 65 };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Controls>;
    return { ...def, ...s, keys: { ...def.keys, ...(s.keys ?? {}) } };
  } catch {
    return def;
  }
}

export const controls = signal<Controls>(load());

export function saveControls(c: Controls) {
  controls.value = c;
  localStorage.setItem(KEY, JSON.stringify(c));
}

/** Нажата ли клавиша действия (Shift — любой из двух) */
export function is(action: Action, code: string): boolean {
  const k = controls.value.keys[action];
  if (k === code) return true;
  if (k === 'ShiftLeft' && code === 'ShiftRight') return true;
  return false;
}

/** Подпись клавиши для подсказок: KeyE → E, Digit1 → 1 */
export function keyLabel(code: string): string {
  return code
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace('ShiftLeft', 'Shift')
    .replace('Space', 'Пробел');
}
