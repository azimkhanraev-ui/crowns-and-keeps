import { createRng, pick } from '../core/rng';
import { leaderInLength } from './budget';
import type { CivDef, Leader } from './civTypes';
import { CIVS } from './civs';
import type { GameLength, Localized } from './eras';

export { CIVS };

export const RANDOM = 'random';

export function findCiv(id: string): CivDef | undefined {
  return CIVS.find((c) => c.id === id);
}

export function findLeader(civId: string, leaderId: string): Leader | undefined {
  return findCiv(civId)?.leaders.find((l) => l.id === leaderId);
}

/** Текст на нужном языке */
export const loc = (l: Localized, lang: string): string => (lang === 'en' ? l.en : l.ru);

/** Все пары «держава + правитель», доступные в длине партии */
export function picksFor(length: GameLength): { civ: CivDef; leader: Leader }[] {
  return CIVS.flatMap((civ) =>
    civ.leaders.filter((l) => leaderInLength(l.peak, length)).map((leader) => ({ civ, leader })),
  );
}

/** Прежние королевства (сохранения версии 1) → держава и правитель */
export const LEGACY_KINGDOMS: Record<string, { civId: string; leaderId: string }> = {
  franks: { civId: 'franks', leaderId: 'charlemagne' },
  nords: { civId: 'nords', leaderId: 'haraldHardrada' },
  byzantium: { civId: 'byzantium', leaderId: 'justinian' },
  horde: { civId: 'mongols', leaderId: 'genghisKhan' },
  england: { civId: 'england', leaderId: 'edward3' },
  empire: { civId: 'empire', leaderId: 'barbarossa' },
  caliphate: { civId: 'caliphate', leaderId: 'harunAlRashid' },
  rus: { civId: 'rus', leaderId: 'yaroslavTheWise' },
  venice: { civId: 'venice', leaderId: 'pietroOrseolo' },
};

export interface CivChoice {
  civId: string;
  leaderId: string;
}

/**
 * Разрешает «случайный» выбор детерминированно по seed. Свой генератор (`civs:` + seed)
 * не сдвигает основной поток случайности партии. Сначала занимаются явные выборы,
 * затем случайные берут свободные державы (повторы — только если свободных не осталось).
 * exclude — запрещённые державы (баны), их не получит никто из случайных.
 */
export function resolveChoices(
  choices: readonly CivChoice[],
  seed: string,
  length: GameLength,
  exclude: readonly string[] = [],
): CivChoice[] {
  const rng = createRng('civs:' + seed);
  const all = picksFor(length);
  const allowed = all.filter((p) => !exclude.includes(p.civ.id));
  const pool = allowed.length > 0 ? allowed : all;
  const taken = new Set(choices.filter((c) => c.civId !== RANDOM).map((c) => c.civId));
  return choices.map((c) => {
    const civ = c.civId === RANDOM ? undefined : findCiv(c.civId);
    if (civ) {
      const leader =
        c.leaderId === RANDOM || !civ.leaders.some((l) => l.id === c.leaderId)
          ? pick(rng, civ.leaders)
          : civ.leaders.find((l) => l.id === c.leaderId)!;
      return { civId: civ.id, leaderId: leader.id };
    }
    const free = pool.filter((p) => !taken.has(p.civ.id));
    const p = pick(rng, free.length > 0 ? free : pool);
    taken.add(p.civ.id);
    return { civId: p.civ.id, leaderId: p.leader.id };
  });
}
