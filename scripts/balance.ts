/**
 * Турнир баланса: npm run balance [-- --games 200] [--check]
 * Пишет docs/BALANCE.md; с --check только проверяет (для ночной сборки): все правители 45–55%,
 * старты в пределах ±10%. Модель партии и её ограничения — в packages/shared/src/data/balanceSim.ts.
 */
import fs from 'node:fs';
import prettier from 'prettier';
import {
  GAME_LENGTHS,
  GAME_LENGTH_IDS,
  MAP_SIZES,
  SIM,
  START_FAIRNESS,
  WORLD_TYPES,
  createGame,
  defaultSettings,
  findLeader,
  picksFor,
  startSpread,
  startValue,
  tournament,
  type TournamentResult,
} from '../packages/shared/src';

const args = process.argv.slice(2);
const check = args.includes('--check');
const games = Number(args[args.indexOf('--games') + 1]) || 200;
const MAPS_PER_KIND = 12;

// ---- честность стартов на настоящих картах ----
const factors: number[] = [];
const spreads: { kind: string; values: number[] }[] = [];
for (const size of ['small', 'medium', 'large'] as const)
  for (const world of WORLD_TYPES.filter((w) => w !== 'random')) {
    const values: number[] = [];
    for (let k = 0; k < MAPS_PER_KIND; k++) {
      const s = defaultSettings(`balance-${size}-${world}-${k}`);
      Object.assign(s, {
        mapSize: size,
        width: MAP_SIZES[size].width,
        height: MAP_SIZES[size].height,
        worldType: world,
      });
      const bot = s.players[1]!;
      s.players = [...s.players, ...Array.from({ length: 3 }, () => ({ ...bot }))];
      const st = createGame(s);
      const v = st.players.map((p) => startValue(st.map, p.startTile));
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      for (const x of v) factors.push(x / mean);
      values.push(startSpread(v));
    }
    spreads.push({ kind: `${size} · ${world}`, values });
  }

// ---- турниры ----
const results: TournamentResult[] = GAME_LENGTH_IDS.map((len) =>
  tournament(
    picksFor(len).map(({ civ, leader }) => ({ civ, leader })),
    len,
    games,
    factors,
  ),
);
// Для сравнения — тот же турнир без защиты от «снежного кома» (C6)
const withoutC6: TournamentResult[] = GAME_LENGTH_IDS.map((len) =>
  tournament(
    picksFor(len).map(({ civ, leader }) => ({ civ, leader })),
    len,
    games,
    factors,
    false,
  ),
);
/** Наибольшее отклонение пары от 50% и разброс общих долей */
const stats = (r: TournamentResult) => {
  let pair = 0;
  r.wins.forEach((row, i) => row.forEach((v, j) => i !== j && (pair = Math.max(pair, Math.abs(v - 0.5)))));
  return { pair, lo: Math.min(...r.overall), hi: Math.max(...r.overall) };
};

const pct = (v: number) => `${Math.round(v * 100)}`;
const name = (id: string) => {
  const [c, l] = id.split('/');
  return findLeader(c!, l!)?.name.ru ?? id;
};
const problems: string[] = [];
for (const r of results)
  r.overall.forEach((v, i) => {
    if (v < SIM.target[0] || v > SIM.target[1])
      problems.push(
        `${r.length}: ${r.ids[i]} — ${pct(v)}% побед (цель ${pct(SIM.target[0])}–${pct(SIM.target[1])}%)`,
      );
  });
for (const s of spreads)
  for (const v of s.values)
    if (v > START_FAIRNESS) problems.push(`старты ${s.kind}: разброс ${(v * 100).toFixed(1)}% (допуск ±10%)`);

const md: string[] = [
  '# Баланс держав',
  '',
  '> Файл создаёт `npm run balance` (ночная сборка проверяет его через `npm run balance -- --check`). Не правьте вручную.',
  '',
  '## Как считается',
  '',
  `- Круговой турнир: каждая пара «держава + правитель» играет ${games} партий друг с другом в каждой длине партии, половину — с обменом стартами.`,
  '- **Пока в игре нет боя и условий победы, партия модельная.** Для каждой эпохи партии берётся сила пары из её кривой (бюджет очков), умножается на качество старта с настоящей карты и на удачу эпохи (разброс 20%). Перевес по сумме немного усиливает следующую эпоху — это «снежный ком». Побеждает тот, у кого больше сумма.',
  '- К кривой применяется выравнивающий коэффициент длины партии (см. CIVS.md, V17).',
  '- Защита от «снежного кома» (C6): если перевес по сумме больше 52/48, отстающий получает прибавку 0,2 × перевес (не больше 10%) — так в модели один на один работает коалиция против лидера. Плоская прибавка +10% проверялась и делала баланс хуже: поздние правители получали её поверх своего подъёма.',
  '- Когда появятся настоящие партии ботов, модель заменится ими; цели и проверки останутся.',
  `- Цель: общая доля побед каждого правителя ${pct(SIM.target[0])}–${pct(SIM.target[1])}%. Отдельные пары могут отклоняться сильнее: это контрпики (ранний пик против позднего).`,
  '',
  '## Честность стартов',
  '',
  `Ценность стартовой позиции — тайл и радиус 2 вокруг, выход к морю и реке. На каждой карте (6 игроков) старты выравниваются так, чтобы каждый отличался от среднего не больше чем на ±10%. Проверено ${spreads.length * MAPS_PER_KIND} карт.`,
  '',
  '| Карта | Средний разброс | Наибольший |',
  '| ----- | --------------- | ---------- |',
  ...spreads.map(
    (s) =>
      `| ${s.kind} | ${((s.values.reduce((a, b) => a + b, 0) / s.values.length) * 100).toFixed(1)}% | ${(Math.max(...s.values) * 100).toFixed(1)}% |`,
  ),
  '',
];
for (const r of results) {
  const g = GAME_LENGTHS[r.length];
  const order = r.overall.map((v, i) => i).sort((a, b) => r.overall[b]! - r.overall[a]!);
  let lo = { v: 1, i: 0, j: 0 };
  let hi = { v: 0, i: 0, j: 0 };
  r.wins.forEach((row, i) =>
    row.forEach((v, j) => {
      if (i === j) return;
      if (v < lo.v) lo = { v, i, j };
      if (v > hi.v) hi = { v, i, j };
    }),
  );
  md.push(
    `## ${g.name.ru} (эпохи ${g.from}–${g.to}), ${r.ids.length} правителей`,
    '',
    '| Правитель | Держава | Побед | |',
    '| --------- | ------- | ----- | - |',
    ...order.map((i) => {
      const v = r.overall[i]!;
      const ok = v >= SIM.target[0] && v <= SIM.target[1];
      return `| ${name(r.ids[i]!)} | ${r.ids[i]!.split('/')[0]} | ${pct(v)}% | ${ok ? '✓' : '⚠'} |`;
    }),
    '',
    `Самая неравная пара: ${name(r.ids[hi.i]!)} против ${name(r.ids[hi.j]!)} — ${pct(hi.v)}% / ${pct(1 - hi.v)}%.`,
    '',
  );
}
md.push(
  '## Влияние защиты от «снежного кома» (C6)',
  '',
  'Тот же турнир с коалицией против лидера и без неё.',
  '',
  '| Длина партии | Общие доли без C6 | с C6 | Самая неравная пара без C6 | с C6 |',
  '| ------------ | ----------------- | ---- | -------------------------- | ---- |',
  ...results.map((r, k) => {
    const a = stats(withoutC6[k]!);
    const b = stats(r);
    const span = (x: { lo: number; hi: number }) => `${pct(x.lo)}–${pct(x.hi)}%`;
    return `| ${GAME_LENGTHS[r.length].name.ru} | ${span(a)} | ${span(b)} | ${pct(0.5 + a.pair)}% | ${pct(0.5 + b.pair)}% |`;
  }),
  '',
);
const world = results.find((r) => r.length === 'world')!;
md.push(
  '## Матрица «Всемирной истории»',
  '',
  'Доля побед правителя строки над правителем столбца, %. Номера столбцов — номера строк.',
  '',
  `| # | Правитель | ${world.ids.map((_, i) => i + 1).join(' | ')} |`,
  `| - | --------- | ${world.ids.map(() => '--').join(' | ')} |`,
  ...world.ids.map(
    (id, i) =>
      `| ${i + 1} | ${name(id)} | ${world.wins[i]!.map((v, j) => (i === j ? '·' : pct(v))).join(' | ')} |`,
  ),
  '',
  problems.length
    ? `## Замечания\n\n${problems.map((p) => `- ${p}`).join('\n')}\n`
    : '## Замечания\n\nНет: все правители в цели, все старты в допуске.\n',
);

const out = await prettier.format(md.join('\n'), {
  parser: 'markdown',
  ...(await prettier.resolveConfig('docs/BALANCE.md')),
});
if (check) {
  if (problems.length) {
    console.error('Баланс вне цели:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('баланс в цели');
} else {
  fs.writeFileSync('docs/BALANCE.md', out);
  console.log(problems.length ? `записано, замечаний: ${problems.length}` : 'записано, всё в цели');
  for (const r of results)
    console.log(
      r.length,
      'мин',
      pct(Math.min(...r.overall)) + '%',
      'макс',
      pct(Math.max(...r.overall)) + '%',
    );
}
