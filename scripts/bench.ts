/**
 * Бенчмарк симуляции: npm run bench — 1500 юнитов (две армии сходятся в бою), мс на тик.
 * Цель: тик укладывается в 50 мс с большим запасом (симуляция идёт в отдельном потоке).
 */
import { FX, Sim, UNIT_TYPE_IDS, defaultMatch } from '../packages/shared/src';

const N = Number(process.argv[2] ?? 1500);
const s = defaultMatch('bench');
s.mapSize = 'medium';
const sim = Sim.create(s);
const kinds = UNIT_TYPE_IDS.filter((t) => t !== 'king');
const [a, b] = sim.state.players;
const c = (128 * FX) as number;
// Добиваем армии до N юнитов: два лагеря по сторонам от центра
for (let i = sim.state.units.length; i < N; i++) {
  const side = i % 2;
  const k = Math.floor(i / 2);
  const x = c + (side ? 14 : -14) * FX + ((k % 20) - 10) * 300;
  const y = c + (Math.floor(k / 20) - 18) * 300;
  if (sim.passableAt(x, y)) sim.spawn(side ? b!.id : a!.id, kinds[k % kinds.length]!, x, y);
}
const ids = (o: number) => sim.state.units.filter((u) => u.owner === o && !u.hero).map((u) => u.id);
sim.step([
  { tick: 0, player: 0, cmd: { type: 'move', units: ids(0), x: c + 6 * FX, y: c, attack: true } },
  { tick: 0, player: 1, cmd: { type: 'move', units: ids(1), x: c - 6 * FX, y: c, attack: true } },
]);
const times: number[] = [];
for (let i = 0; i < 600; i++) {
  const t0 = performance.now();
  sim.step();
  times.push(performance.now() - t0);
}
times.sort((x, y) => x - y);
const avg = times.reduce((x, y) => x + y, 0) / times.length;
console.log(`юнитов: ${sim.state.units.filter((u) => !u.dead).length} живых из ${N}`);
console.log(
  `тик: среднее ${avg.toFixed(2)} мс, 95% ${times[Math.floor(times.length * 0.95)]!.toFixed(2)} мс, макс ${times.at(-1)!.toFixed(2)} мс`,
);
