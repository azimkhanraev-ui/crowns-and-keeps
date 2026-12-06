/**
 * Целочисленная арифметика симуляции (DESIGN.md D2). Координаты — в 1/FX тайла, углы — ANGLES
 * делений круга, синус и косинус — из таблицы в масштабе TRIG_ONE. Таблицы строятся сложением,
 * умножением и делением в одном и том же порядке, поэтому побитово одинаковы во всех движках.
 */
export const FX = 256;
export const ANGLES = 4096;
export const TRIG_ONE = 16384;
const QUARTER = ANGLES / 4;
const PI = 3.141592653589793;

const SIN = new Int32Array(ANGLES);
{
  for (let i = 0; i <= QUARTER; i++) {
    // Ряд Тейлора до x^17 на [0, π/2]: погрешность < 1e-9, после округления — точное значение
    const x = (i * PI) / (2 * QUARTER);
    const x2 = x * x;
    let term = x;
    let sum = x;
    for (let k = 1; k <= 8; k++) {
      term = (-term * x2) / (2 * k * (2 * k + 1));
      sum += term;
    }
    const v = Math.round(sum * TRIG_ONE);
    SIN[i] = v;
    SIN[2 * QUARTER - i] = v;
  }
  for (let i = 1; i < 2 * QUARTER; i++) SIN[2 * QUARTER + i] = -SIN[i]!;
}

/** Нормализует угол в [0, ANGLES) */
export function wrapAngle(a: number): number {
  return ((a % ANGLES) + ANGLES) % ANGLES;
}
export function isin(a: number): number {
  return SIN[wrapAngle(a)]!;
}
export function icos(a: number): number {
  return SIN[wrapAngle(a + QUARTER)]!;
}
/** Разность углов в (−ANGLES/2, ANGLES/2] */
export function angleDiff(a: number, b: number): number {
  let d = wrapAngle(a - b);
  if (d > ANGLES / 2) d -= ANGLES;
  return d;
}

/** Целочисленный корень (пол) */
export function isqrt(n: number): number {
  if (n <= 0) return 0;
  let r = Math.floor(Math.sqrt(n));
  while (r * r > n) r--;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
}

/** Деление с отбрасыванием дробной части (к нулю) */
export function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

// atan на [0, 1] через обратный поиск по таблице синусов — только целые сравнения
const ATAN_STEPS = 1024;
const ATAN = new Int16Array(ATAN_STEPS + 1);
{
  let a = 0;
  for (let r = 0; r <= ATAN_STEPS; r++) {
    // наибольший угол a ≤ 45°, у которого tan(a) ≤ r / ATAN_STEPS
    while (a < QUARTER / 2 && SIN[a + 1]! * ATAN_STEPS <= r * SIN[QUARTER - a - 1]!) a++;
    ATAN[r] = a;
  }
}

/** Угол вектора (dx, dy) в делениях круга; 0 — вдоль +x, рост — к +y */
export function iatan2(dy: number, dx: number): number {
  if (dx === 0 && dy === 0) return 0;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  let a: number;
  if (ax >= ay) a = ATAN[Math.trunc((ay * ATAN_STEPS) / ax)]!;
  else a = QUARTER - ATAN[Math.trunc((ax * ATAN_STEPS) / ay)]!;
  if (dx < 0) a = 2 * QUARTER - a;
  if (dy < 0) a = ANGLES - a;
  return wrapAngle(a);
}

/** Длина вектора (целая) */
export function ilen(dx: number, dy: number): number {
  return isqrt(dx * dx + dy * dy);
}
