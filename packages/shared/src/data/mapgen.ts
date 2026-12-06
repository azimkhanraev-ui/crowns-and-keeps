import type { WorldType } from './settings';

/** Параметры генератора карты по типу мира. Все доли — от числа тайлов. */
export interface WorldProfile {
  /** Базовая доля суши при seaLevel = 50 */
  landFraction: number;
  /** Число «ядер» материков: [min, max] */
  cores: [number, number];
  /** Радиус ядра в долях от min(width, height) */
  coreRadius: number;
  /** Вес шумовой составляющей высоты (остальное — ядра) */
  noiseWeight: number;
  /** Частота шума (меньше — крупнее формы) */
  noiseFreq: number;
  mountainMul: number;
  hillMul: number;
  /** Доля «хребтового» шума в высоте гор */
  ridge: number;
}

export const WORLD_PROFILES: Record<Exclude<WorldType, 'random'>, WorldProfile> = {
  continents: {
    landFraction: 0.42,
    cores: [2, 3],
    coreRadius: 0.3,
    noiseWeight: 0.55,
    noiseFreq: 0.09,
    mountainMul: 1,
    hillMul: 1,
    ridge: 0.7,
  },
  archipelago: {
    landFraction: 0.3,
    cores: [7, 14],
    coreRadius: 0.12,
    noiseWeight: 0.6,
    noiseFreq: 0.16,
    mountainMul: 0.7,
    hillMul: 1.1,
    ridge: 0.55,
  },
  plains: {
    landFraction: 0.58,
    cores: [1, 1],
    coreRadius: 0.55,
    noiseWeight: 0.45,
    noiseFreq: 0.07,
    mountainMul: 0.45,
    hillMul: 0.6,
    ridge: 0.55,
  },
  highlands: {
    landFraction: 0.52,
    cores: [1, 2],
    coreRadius: 0.45,
    noiseWeight: 0.5,
    noiseFreq: 0.08,
    mountainMul: 1.9,
    hillMul: 1.5,
    ridge: 0.8,
  },
};

export const MAPGEN = {
  /** Насколько ползунок моря (0..100) сдвигает долю суши: ±0.25 */
  seaSliderRange: 0.25,
  landFractionClamp: [0.12, 0.85] as [number, number],
  /** Доля гор среди суши: base + slider × perSlider */
  mountainBase: 0.03,
  mountainPerSlider: 0.1,
  hillBase: 0.1,
  hillPerSlider: 0.14,
  /** Доля леса среди подходящей суши при forests = 100 */
  forestMax: 0.55,
  /** Ширина кромки океана в тайлах */
  edgeOcean: 2,
  /** Озеро — водоём, не касающийся края, не больше этого числа тайлов (или W*H/lakeDivisor) */
  lakeMaxTiles: 6,
  lakeDivisor: 300,
  /** Одна река на столько тайлов суши */
  landPerRiver: 30,
  minRiverLength: 3,
  maxRiverLength: 40,
  resourceChanceLand: 0.16,
  resourceChanceWater: 0.1,
  marshChance: 0.35,
  oasisChance: 0.06,
  /** Пороги температуры (0 — север, 1 — юг) */
  snowTemp: 0.1,
  tundraTemp: 0.2,
  desertTemp: 0.74,
  desertMoisture: 0.5,
  /** Минимальный размер массива суши для стартовой позиции */
  minStartRegion: 18,
} as const;
