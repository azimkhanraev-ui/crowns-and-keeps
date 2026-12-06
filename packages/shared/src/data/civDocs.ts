import { RADAR_AXES, unitScore, type RadarAxis } from './budget';
import { BUILDINGS } from './buildings';
import type { CivDef, Trait, UniqueUnit } from './civTypes';
import { pickReport } from './civValidate';
import { ERA_ROMAN, type Era } from './eras';
import { UNITS } from './units';

/** Справочник держав для docs/CIVS.md — генерируется из данных (`npm run civs`). */

export const DOCS_START = '<!-- civs:generated:start -->';
export const DOCS_END = '<!-- civs:generated:end -->';

const ARCH_RU: Record<string, string> = {
  conqueror: 'Завоеватель',
  builder: 'Строитель',
  scholar: 'Учёный',
  merchant: 'Торговец',
  diplomat: 'Дипломат',
  seafarer: 'Мореход',
};
const AXIS_RU: Record<RadarAxis, string> = {
  war: 'Война',
  economy: 'Экономика',
  science: 'Наука',
  diplomacy: 'Дипломатия',
  culture: 'Культура',
  navy: 'Флот',
};
const f1 = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
const eras = (p: [Era, Era]) => (p[0] === p[1] ? ERA_ROMAN[p[0]] : `${ERA_ROMAN[p[0]]}–${ERA_ROMAN[p[1]]}`);
const trait = (t: Trait) => `**${t.name.ru}** — ${t.text.ru}`;

function unitLine(u: UniqueUnit): string {
  const b = UNITS[u.replaces]!;
  const s = u.stats;
  return (
    `**${u.name.ru}** вместо «${b.name.ru}» (эпоха ${ERA_ROMAN[b.era]}): ` +
    `атака ${s.attack}/${b.attack}, защита ${s.defense}/${b.defense}, движение ${s.moves}/${b.moves}, ` +
    `дальность ${s.range}/${b.range}, цена ${s.cost}/${b.cost}, содержание ${s.upkeep}/${b.upkeep}` +
    (u.abilities.length ? `, способности: ${u.abilities.join(', ')}` : '') +
    `; сумма ${f1(unitScore(s, u.abilities))} против ${f1(unitScore(b, b.abilities))}. ${u.text.ru}`
  );
}

export function civDocs(civs: readonly CivDef[]): string {
  const out: string[] = [];
  out.push(
    '_Сгенерировано из `packages/shared/src/data/civs/*.json` командой `npm run civs`._',
    '',
    '| Держава | Правитель | Архетипы | Пик | Профиль | Бюджет | Сила по эпохам I–VI |',
    '| ------- | --------- | -------- | --- | ------- | ------ | ------------------- |',
  );
  for (const c of civs)
    for (const l of c.leaders) {
      const r = pickReport({ civ: c, leader: l });
      const mid = (l.peak[0] + l.peak[1]) / 2;
      out.push(
        `| ${c.name.ru} | ${l.name.ru} | ${l.archetypes.map((a) => ARCH_RU[a]).join(', ')} | ${eras(l.peak)} | ` +
          `${mid <= 2 ? 'ранний' : mid <= 4 ? 'средний' : 'поздний'} | ${f1(r.total)} | ${r.curve.map(f1).join(' · ')} |`,
      );
    }
  for (const c of civs) {
    const b = c.uniqueBuilding;
    out.push(
      '',
      `### ${c.name.ru}`,
      '',
      c.history.ru,
      '',
      `- ${trait(c.bonuses[0])}`,
      `- ${trait(c.bonuses[1])}`,
      `- Штраф: ${trait(c.penalty)}`,
      `- Юнит: ${unitLine(c.uniqueUnit)}`,
      `- Здание: **${b.name.ru}** вместо «${BUILDINGS[b.replaces]?.name.ru ?? b.replaces}». ${b.text.ru}`,
    );
    for (const l of c.leaders) {
      const r = pickReport({ civ: c, leader: l });
      out.push(
        '',
        `#### ${l.name.ru} (${l.years.ru})`,
        '',
        `${l.title.ru}. ${l.history.ru}`,
        '',
        `- ${trait(l.bonus)}`,
        ...(l.penalty ? [`- Штраф: ${trait(l.penalty)}`] : []),
        `- Указ: **${l.edict.name.ru}** (раз в ${l.edict.cooldown} ходов) — ${l.edict.text.ru}`,
        ...(l.uniqueUnit ? [`- Юнит правителя: ${unitLine(l.uniqueUnit)}`] : []),
        ...(l.uniqueBuilding
          ? [`- Здание правителя: **${l.uniqueBuilding.name.ru}**. ${l.uniqueBuilding.text.ru}`]
          : []),
        `- Хорош против: ${l.goodAgainst.ru}`,
        `- Слаб против: ${l.weakAgainst.ru}`,
        `- Радар: ${RADAR_AXES.map((a) => `${AXIS_RU[a]} ${f1(r.radar[a])}`).join(' · ')}`,
      );
    }
  }
  return out.join('\n');
}

/** Вставляет справочник между маркерами */
export function withDocs(md: string, civs: readonly CivDef[]): string {
  const a = md.indexOf(DOCS_START);
  const b = md.indexOf(DOCS_END);
  if (a < 0 || b < a) throw new Error('В docs/CIVS.md нет маркеров справочника');
  return md.slice(0, a + DOCS_START.length) + '\n\n' + civDocs(civs) + '\n\n' + md.slice(b);
}
