import { createRng, nextFloat } from '../core/rng';
import { pickReport } from './civValidate';
import { lengthBalance } from './budget';
import type { CivPick } from './civTypes';
import { GAME_LENGTHS, erasIn, type GameLength } from './eras';
import { ANTI_SNOWBALL } from '../rules/antiSnowball';

/**
 * Модельный турнир баланса (docs/BALANCE.md). Пока в игре нет боя и условий победы, партия
 * разыгрывается по кривым силы пар: в каждой эпохе партии сила = кривая × качество старта × шум,
 * ранний перевес немного усиливает следующие эпохи («снежный ком»), а коалиция против лидера
 * (этап C6) его гасит.
 * Победитель — у кого больше сумма. Когда появятся настоящие партии ботов, `simulate`
 * заменяется на них, а отчёт и проверки остаются прежними.
 */
export const SIM = {
  /** Разброс удачи за эпоху (стандартное отклонение) */
  noise: 0.2,
  /** Насколько перевес по сумме усиливает следующую эпоху */
  snowball: 0.15,
  /**
   * Коалиция в модели один на один: если доля суммы лидера больше этой, отстающий получает
   * ANTI_SNOWBALL.coalitionBonus (в партии на нескольких — порог 35% очков или 30% суши)
   */
  coalitionShare: 0.52,
  /** Прибавка отстающему растёт с перевесом лидера: gain × перевес, но не больше coalitionBonus */
  coalitionGain: 0.2,
  /** Цель для общей доли побед правителя */
  target: [0.45, 0.55] as const,
};

/** Приближённо нормальный шум: сумма 12 равномерных − 6 (без тригонометрии — воспроизводимо побитово) */
function gauss(rng: ReturnType<typeof createRng>): number {
  let s = 0;
  for (let i = 0; i < 12; i++) s += nextFloat(rng);
  return s - 6;
}

/** Одна модельная партия: true — победил a. startA/startB — качество старта (1 — среднее). */
export function simulate(
  a: readonly number[],
  b: readonly number[],
  length: GameLength,
  seed: string,
  startA = 1,
  startB = 1,
  antiSnowball = true,
): boolean {
  const snowball = SIM.snowball;
  const rng = createRng(seed);
  const g = GAME_LENGTHS[length];
  let sa = 0;
  let sb = 0;
  let lead = 0;
  for (const e of erasIn(g.from, g.to)) {
    // Коалиция против лидера (C6)
    const help = (behind: number) =>
      antiSnowball && behind > 2 * SIM.coalitionShare - 1
        ? 1 + Math.min(ANTI_SNOWBALL.coalitionBonus, SIM.coalitionGain * behind)
        : 1;
    const helpA = help(-lead);
    const helpB = help(lead);
    const fa =
      a[e - 1]! *
      startA *
      helpA *
      Math.max(0.2, 1 + SIM.noise * gauss(rng)) *
      (1 + snowball * Math.max(0, lead));
    const fb =
      b[e - 1]! *
      startB *
      helpB *
      Math.max(0.2, 1 + SIM.noise * gauss(rng)) *
      (1 + snowball * Math.max(0, -lead));
    sa += fa;
    sb += fb;
    lead = (sa - sb) / (sa + sb);
  }
  return sa === sb ? nextFloat(rng) < 0.5 : sa > sb;
}

export interface TournamentResult {
  length: GameLength;
  ids: string[];
  /** wins[i][j] — доля побед i над j */
  wins: number[][];
  /** Общая доля побед каждого */
  overall: number[];
  games: number;
}

/**
 * Круговой турнир: каждая пара играет `games` партий (половину — со сменой мест).
 * starts — выборка качества стартов с настоящих карт.
 */
export function tournament(
  picks: readonly CivPick[],
  length: GameLength,
  games: number,
  starts: readonly number[],
  antiSnowball = true,
): TournamentResult {
  // Кривые с выравнивающим коэффициентом длины партии — так же, как в настоящей партии
  const curves = picks.map((p) => {
    const c = pickReport(p).curve;
    const k = lengthBalance(c, length);
    return c.map((v) => v * k);
  });
  const n = picks.length;
  const wins = Array.from({ length: n }, () => Array<number>(n).fill(0.5));
  let k = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let w = 0;
      for (let g = 0; g < games; g++) {
        const sa = starts[k++ % starts.length]!;
        const sb = starts[k++ % starts.length]!;
        const seed = `${length}:${picks[i]!.leader.id}:${picks[j]!.leader.id}:${g}`;
        // Половина партий — с обменом стартами, чтобы старт не решал пару
        const aWins =
          g % 2 === 0
            ? simulate(curves[i]!, curves[j]!, length, seed, sa, sb, antiSnowball)
            : !simulate(curves[j]!, curves[i]!, length, seed, sa, sb, antiSnowball);
        if (aWins) w++;
      }
      wins[i]![j] = w / games;
      wins[j]![i] = 1 - w / games;
    }
  const overall = wins.map(
    (row, i) => row.reduce((s, v, j) => (j === i ? s : s + v), 0) / Math.max(1, n - 1),
  );
  return { length, ids: picks.map((p) => `${p.civ.id}/${p.leader.id}`), wins, overall, games };
}
