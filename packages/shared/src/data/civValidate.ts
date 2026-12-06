import {
  BUDGET_TOLERANCE,
  BUDGET_TOTAL,
  BUILDING_RULES,
  BUILDING_TOLERANCE,
  MODE_TOLERANCE,
  PEAK_MIN,
  PENALTY_MIN,
  RULES,
  EVENT_OPTION_SPREAD,
  EVENT_VALUE,
  eventOptionValue,
  UNIT_ABILITIES,
  UNIT_TOLERANCE,
  buildingScore,
  leaderInLength,
  modeArea,
  peakEras,
  powerOf,
  unitScore,
  type PowerReport,
  lengthBalance,
} from './budget';
import { BUILDINGS } from './buildings';
import { pickBuilding, pickUnit, type CivDef, type CivPick, type Effect, type UniqueUnit } from './civTypes';
import { ERA_ROMAN, GAME_LENGTH_IDS, type Era, type GameLength } from './eras';
import { findCiv } from './civRegistry';
import { UNITS } from './units';

/**
 * Проверка данных держав (без zod — схему проверяет civSchema.ts).
 * Возвращает понятные человеку ошибки: что не так и на сколько.
 */

export interface PickReport extends PowerReport {
  civ: string;
  leader: string;
  peak: Era[];
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

export function unitIssues(u: UniqueUnit): string[] {
  const base = UNITS[u.replaces];
  if (!base || !base.slot) return [`юнит ${u.id}: заменяемый «${u.replaces}» не боевой базовый юнит`];
  const errs: string[] = [];
  const sb = unitScore(base, base.abilities);
  const su = unitScore(u.stats, u.abilities);
  if (Math.abs(su - sb) > Math.abs(sb) * UNIT_TOLERANCE)
    errs.push(
      `юнит ${u.id}: сумма характеристик ${fmt(su)} против ${fmt(sb)} у «${u.replaces}» ` +
        `(${fmt(((su - sb) / sb) * 100)}%, допуск ±${UNIT_TOLERANCE * 100}%)`,
    );
  const s = u.stats;
  const better =
    s.attack > base.attack ||
    s.defense > base.defense ||
    s.hp > base.hp ||
    s.moves > base.moves ||
    s.range > base.range ||
    s.vision > base.vision ||
    s.cost < base.cost ||
    s.upkeep < base.upkeep ||
    u.abilities.some((a) => !base.abilities.includes(a));
  const worse =
    s.attack < base.attack ||
    s.defense < base.defense ||
    s.hp < base.hp ||
    s.moves < base.moves ||
    s.range < base.range ||
    s.vision < base.vision ||
    s.cost > base.cost ||
    s.upkeep > base.upkeep;
  if (!better || !worse)
    errs.push(`юнит ${u.id}: преимущество должно оплачиваться слабостью (и лучше, и хуже базового)`);
  for (const a of u.abilities) if (!UNIT_ABILITIES[a]) errs.push(`юнит ${u.id}: нет способности «${a}»`);
  return errs;
}

function effectIssues(where: string, effects: Effect[], kind: 'passive' | 'instant' = 'passive'): string[] {
  const errs: string[] = [];
  for (const e of effects)
    if (e.k === 'rule') {
      const r = RULES[e.id];
      if (!r) errs.push(`${where}: нет правила «${e.id}» в каталоге RULES`);
      else if (r.kind !== kind) errs.push(`${where}: правило «${e.id}» не ${kind}`);
    }
  return errs;
}

export function pickReport(p: CivPick): PickReport {
  const u = pickUnit(p);
  const b = pickBuilding(p);
  const base = UNITS[u.replaces];
  const r = powerOf(p, base?.era ?? 1, BUILDINGS[b.replaces]?.era ?? 1, base?.slot === 'naval');
  return { ...r, civ: p.civ.id, leader: p.leader.id, peak: peakEras(r.curve) };
}

export function pickIssues(p: CivPick): string[] {
  const errs: string[] = [];
  const who = `${p.civ.id}/${p.leader.id}`;
  const L = p.leader;
  errs.push(...effectIssues(`${who} бонус`, L.bonus.effects));
  if (L.penalty) errs.push(...effectIssues(`${who} штраф`, L.penalty.effects));
  errs.push(...effectIssues(`${who} указ`, L.edict.effects));
  for (const id of L.edict.instant) {
    const r = RULES[id];
    if (!r || r.kind !== 'instant') errs.push(`${who} указ: «${id}» не разовый эффект из RULES`);
  }
  if (L.uniqueUnit) errs.push(...unitIssues(L.uniqueUnit));
  if (L.uniqueBuilding) errs.push(...buildingIssues(L.uniqueBuilding));

  const r = pickReport(p);
  const dev = r.total - BUDGET_TOTAL;
  if (Math.abs(dev) > BUDGET_TOTAL * BUDGET_TOLERANCE)
    errs.push(
      `${who}: бюджет ${fmt(r.total)} из ${BUDGET_TOTAL} (${dev > 0 ? 'лишних' : 'не хватает'} ${fmt(Math.abs(dev))}; ` +
        `по эпохам ${r.curve.map(fmt).join(' / ')})`,
    );
  for (const len of GAME_LENGTH_IDS) {
    if (!leaderInLength(L.peak, len)) continue;
    const { area, norm } = modeArea(r.curve, len);
    if (Math.abs(area - norm) > norm * MODE_TOLERANCE)
      errs.push(`${who}: в режиме «${len}» ${fmt(area)} очков при норме ${norm} (±${MODE_TOLERANCE * 100}%)`);
  }
  const mean = r.total / r.curve.length;
  const max = Math.max(...r.curve);
  if (max < mean * PEAK_MIN) errs.push(`${who}: пик не заметен (${fmt(max)} при среднем ${fmt(mean)})`);
  if (!r.peak.some((e) => e >= L.peak[0] && e <= L.peak[1]))
    errs.push(
      `${who}: заявлен пик ${ERA_ROMAN[L.peak[0]]}–${ERA_ROMAN[L.peak[1]]}, а по кривой — ${r.peak.map((e) => ERA_ROMAN[e]).join(', ')}`,
    );
  if (-r.penaltyCivil < PENALTY_MIN)
    errs.push(
      `${who}: штраф державы возвращает ${fmt(-r.penaltyCivil)} очков, нужно не меньше ${PENALTY_MIN}`,
    );
  const traits = [...p.civ.bonuses, L.bonus];
  if (!traits.some((t) => t.effects.some((e) => e.k === 'rule' && (RULES[e.id]?.cost ?? 0) > 0)))
    errs.push(`${who}: нет особого правила — «стиля игры»`);
  return errs;
}

export function buildingIssues(b: {
  id: string;
  replaces: string;
  cost: number;
  effects: CivDef['uniqueBuilding']['effects'];
}): string[] {
  const base = BUILDINGS[b.replaces];
  if (!base) return [`здание ${b.id}: нет обычного здания «${b.replaces}»`];
  const errs: string[] = [];
  if (Math.abs(b.cost - base.cost) > base.cost * 0.05)
    errs.push(`здание ${b.id}: цена ${b.cost}, а у «${b.replaces}» ${base.cost} (±5%)`);
  const sb = buildingScore(base.effects);
  const su = buildingScore(b.effects);
  if (Math.abs(su - sb) > sb * BUILDING_TOLERANCE)
    errs.push(
      `здание ${b.id}: ценность эффектов ${fmt(su)} против ${fmt(sb)} у «${b.replaces}» (±${BUILDING_TOLERANCE * 100}%)`,
    );
  for (const e of b.effects)
    if (e.k === 'rule' && !BUILDING_RULES[e.id]) errs.push(`здание ${b.id}: нет правила «${e.id}»`);
  return errs;
}

export function civIssues(civ: CivDef): string[] {
  const errs: string[] = [];
  for (const t of [...civ.bonuses, civ.penalty]) errs.push(...effectIssues(`${civ.id} ${t.id}`, t.effects));
  errs.push(...unitIssues(civ.uniqueUnit), ...buildingIssues(civ.uniqueBuilding));
  for (const leader of civ.leaders) {
    errs.push(...pickIssues({ civ, leader }));
    if (!leader.ai) errs.push(`${civ.id}/${leader.id}: нет подсказок для ИИ (ai)`);
    if (!leader.lines) errs.push(`${civ.id}/${leader.id}: нет реплик (lines)`);
  }
  const events = civ.events ?? [];
  if (events.length < 3) errs.push(`${civ.id}: событий ${events.length}, нужно 3–5`);
  for (const ev of events) {
    const where = `${civ.id} событие ${ev.id}`;
    const values = ev.options.map((o) => eventOptionValue(o));
    for (const [i, o] of ev.options.entries()) {
      errs.push(
        ...effectIssues(
          `${where} вариант ${i + 1}`,
          o.effects.filter((e) => !(e.k === 'rule' && RULES[e.id]?.kind === 'instant')),
        ),
      );
      const v = values[i]!;
      if (v < EVENT_VALUE[0] || v > EVENT_VALUE[1])
        errs.push(
          `${where}: вариант ${i + 1} стоит ${v} очков, допустимо ${EVENT_VALUE[0]}–${EVENT_VALUE[1]}`,
        );
    }
    if (Math.max(...values) > EVENT_OPTION_SPREAD * Math.min(...values))
      errs.push(`${where}: варианты неравноценны (${values.join(' / ')})`);
  }
  return errs;
}

/** Проверка всего списка: уникальность id и каждая держава */
export function allIssues(civs: readonly CivDef[]): string[] {
  const errs: string[] = [];
  const seen = new Set<string>([...Object.keys(UNITS), ...Object.keys(BUILDINGS)]);
  const claim = (id: string, what: string) => {
    if (seen.has(id)) errs.push(`повторяется id ${what} «${id}»`);
    seen.add(id);
  };
  for (const c of civs) {
    claim(c.id, 'державы');
    claim(c.uniqueUnit.id, 'юнита');
    claim(c.uniqueBuilding.id, 'здания');
    for (const e of c.events ?? []) claim(`${c.id}.${e.id}`, 'события');
    for (const l of c.leaders) {
      claim(l.id, 'правителя');
      if (l.uniqueUnit) claim(l.uniqueUnit.id, 'юнита');
      if (l.uniqueBuilding) claim(l.uniqueBuilding.id, 'здания');
    }
    errs.push(...civIssues(c));
  }
  return errs;
}

/** Выравнивающий коэффициент пары для длины партии (1 — если пара неизвестна) */
export function pairBalance(civId: string, leaderId: string, len: GameLength): number {
  const civ = findCiv(civId);
  const leader = civ?.leaders.find((l) => l.id === leaderId);
  return civ && leader ? lengthBalance(pickReport({ civ, leader }).curve, len) : 1;
}
