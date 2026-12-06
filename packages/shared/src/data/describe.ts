import { RULES } from './budget';
import type { Edict, Effect } from './civTypes';
import { ERA_ROMAN } from './eras';

/**
 * Человеческое описание эффектов (ru/en) — для экрана выбора, справочника и генерации
 * текстов в data/civs. Описание всегда совпадает с числами, потому что строится из них.
 */
type Lang = 'ru' | 'en';

const RES: Record<string, [string, string]> = {
  food: ['еды', 'food'],
  production: ['производства', 'production'],
  gold: ['золота', 'gold'],
  science: ['науки', 'science'],
  culture: ['культуры', 'culture'],
  influence: ['влияния', 'influence'],
  wood: ['дерева', 'wood'],
  stone: ['камня', 'stone'],
  iron: ['железа', 'iron'],
};
// [ru, en]
const WHO: Record<string, [string, string]> = {
  buildings: ['Здания', 'Buildings'],
  units: ['Отряды', 'Units'],
  techs: ['Технологии', 'Technologies'],
  wonders: ['Чудеса света', 'Wonders'],
  settlers: ['Поселенцы', 'Settlers'],
  admin: ['Управление городами', 'Administration'],
  walls: ['Стены', 'Walls'],
  mercenaries: ['Наёмники', 'Mercenaries'],
  upgrades: ['Улучшение отрядов', 'Unit upgrades'],
  infantry: ['Пехота', 'Infantry'],
  cavalry: ['Кавалерия', 'Cavalry'],
  ranged: ['Стрелки', 'Ranged units'],
  siege: ['Осадные машины', 'Siege engines'],
  naval: ['Корабли', 'Ships'],
  all: ['Все отряды', 'All units'],
  land: ['Сухопутные отряды', 'Land units'],
  civilian: ['Поселенцы и рабочие', 'Civilians'],
};
const sign = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
const abs = (n: number) => Math.abs(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const who = (k: string, l: Lang) => (WHO[k] ?? [k, k])[l === 'ru' ? 0 : 1];

export function describeEffect(e: Effect, l: Lang): string {
  const ru = l === 'ru';
  let s: string;
  switch (e.k) {
    case 'yield':
      s = `${sign(e.pct)}% ${ru ? RES[e.res]![0] : RES[e.res]![1]}`;
      break;
    case 'cost':
      s = ru
        ? `${who(e.what, l)} на ${abs(e.pct)}% ${e.pct < 0 ? 'дешевле' : 'дороже'}`
        : `${who(e.what, l)} cost ${abs(e.pct)}% ${e.pct < 0 ? 'less' : 'more'}`;
      break;
    case 'upkeep':
      s = ru
        ? `Содержание ${e.what === 'units' ? 'армии' : 'зданий'} на ${abs(e.pct)}% ${e.pct < 0 ? 'дешевле' : 'дороже'}`
        : `${e.what === 'units' ? 'Army' : 'Building'} upkeep ${e.pct < 0 ? '−' : '+'}${abs(e.pct)}%`;
      break;
    case 'combat': {
      const mode = e.mode
        ? ru
          ? e.mode === 'attack'
            ? ' в атаке'
            : ' в обороне'
          : e.mode === 'attack'
            ? ' in attack'
            : ' in defence'
        : '';
      s = ru
        ? `${who(e.vs, l)} на ${abs(e.pct)}% ${e.pct > 0 ? 'сильнее' : 'слабее'}${mode}`
        : `${who(e.vs, l)} ${abs(e.pct)}% ${e.pct > 0 ? 'stronger' : 'weaker'}${mode}`;
      break;
    }
    case 'moves':
      s = ru ? `${who(e.who, l)}: движение ${sign(e.add)}` : `${who(e.who, l)}: ${sign(e.add)} movement`;
      break;
    case 'vision':
      s = ru ? `Обзор ${sign(e.add)}` : `${sign(e.add)} vision`;
      break;
    case 'stability':
      s = ru ? `Стабильность городов ${sign(e.add)}` : `${sign(e.add)} city stability`;
      break;
    case 'trade':
      s = ru ? `${sign(e.pct)}% дохода от торговли` : `${sign(e.pct)}% trade income`;
      break;
    case 'warWeariness':
      s = ru
        ? `Усталость от войны на ${abs(e.pct)}% ${e.pct > 0 ? 'выше' : 'ниже'}`
        : `War weariness ${e.pct > 0 ? '+' : '−'}${abs(e.pct)}%`;
      break;
    case 'overextension':
      s = ru
        ? `Перенапряжение империи на ${abs(e.pct)}% ${e.pct > 0 ? 'сильнее' : 'слабее'}`
        : `Imperial overextension ${e.pct > 0 ? '+' : '−'}${abs(e.pct)}%`;
      break;
    case 'rule': {
      const r = RULES[e.id];
      s = r ? cap(ru ? r.ru : r.en) : e.id;
      break;
    }
  }
  if (e.eras) {
    const [a, b] = e.eras;
    const span = a === b ? ERA_ROMAN[a] : `${ERA_ROMAN[a]}–${ERA_ROMAN[b]}`;
    s += ru ? ` (эпох${a === b ? 'а' : 'и'} ${span})` : ` (era${a === b ? '' : 's'} ${span})`;
  }
  return s;
}

export function describeEffects(effects: readonly Effect[], l: Lang): string {
  return effects.map((e) => describeEffect(e, l)).join('. ') + '.';
}

export function describeEdict(ed: Edict, l: Lang): string {
  const ru = l === 'ru';
  const parts: string[] = [];
  for (const id of ed.instant) {
    const r = RULES[id];
    if (r) parts.push(cap(ru ? r.ru : r.en));
  }
  if (ed.effects.length)
    parts.push(
      (ru ? `На ${ed.duration} ходов: ` : `For ${ed.duration} turns: `) +
        ed.effects.map((e) => describeEffect(e, l).replace(/^./, (c) => c.toLowerCase())).join(', '),
    );
  return parts.join('. ') + '.';
}
