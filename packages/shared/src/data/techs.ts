import { ERAS, GAME_LENGTHS, type Era, type GameLength, type Localized } from './eras';

/**
 * Дерево технологий: 6 эпох × 10 технологий, 4 ветви (docs/CIVS.md, раздел 2).
 * Единое для всех держав — эпоха правителя задаёт стиль, а не доступ к технологиям.
 * `unlocks` — id базовых юнитов, зданий и чудес; каждый открывается ровно одной технологией.
 */
export type TechBranch = 'military' | 'economy' | 'knowledge' | 'culture';
export const TECH_BRANCHES: Record<TechBranch, Localized> = {
  military: { ru: 'Военное дело', en: 'Warfare' },
  economy: { ru: 'Хозяйство', en: 'Economy' },
  knowledge: { ru: 'Знание и управление', en: 'Learning and Statecraft' },
  culture: { ru: 'Культура и вера', en: 'Culture and Faith' },
};

export interface TechDef {
  id: string;
  name: Localized;
  era: Era;
  branch: TechBranch;
  cost: number;
  requires: string[];
  unlocks: string[];
}

/** Базовая цена технологии по эпохам; внутри эпохи — до +20% по глубине */
export const ERA_TECH_COST: Record<Era, number> = { 1: 30, 2: 70, 3: 140, 4: 230, 5: 350, 6: 500 };

type Row = [id: string, ru: string, en: string, branch: TechBranch, requires: string[], unlocks: string[]];

// prettier-ignore
const TREE: Record<Era, Row[]> = {
  1: [
    ['agriculture', 'Земледелие', 'Agriculture', 'economy', [], ['granary']],
    ['animalHusbandry', 'Скотоводство', 'Animal Husbandry', 'economy', [], []],
    ['mining', 'Горное дело', 'Mining', 'economy', [], ['workshop']],
    ['sailing', 'Мореплавание', 'Sailing', 'economy', [], ['galley']],
    ['archery', 'Стрельба из лука', 'Archery', 'military', [], ['archer']],
    ['bronzeWorking', 'Обработка бронзы', 'Bronze Working', 'military', ['mining'], ['barracks', 'ram']],
    ['theWheel', 'Колесо', 'The Wheel', 'military', ['animalHusbandry'], ['chariot']],
    ['masonry', 'Каменная кладка', 'Masonry', 'knowledge', ['mining'], ['palisade', 'pyramids']],
    ['writing', 'Письменность', 'Writing', 'knowledge', [], ['monument', 'greatZiggurat']],
    ['mysticism', 'Мистицизм', 'Mysticism', 'culture', [], ['shrine', 'stonehenge']],
  ],
  2: [
    ['ironWorking', 'Обработка железа', 'Iron Working', 'military', ['bronzeWorking'], ['swordsman']],
    ['horsebackRiding', 'Верховая езда', 'Horseback Riding', 'military', ['theWheel'], ['horseman', 'stable']],
    ['compositeBow', 'Составной лук', 'Composite Bow', 'military', ['archery', 'theWheel'], ['compositeArcher']],
    ['mathematics', 'Математика', 'Mathematics', 'knowledge', ['writing'], ['catapult']],
    ['philosophy', 'Философия', 'Philosophy', 'knowledge', ['writing', 'mysticism'], ['library', 'greatLibrary']],
    ['construction', 'Строительство', 'Construction', 'economy', ['masonry'], ['walls', 'greatWall']],
    ['currency', 'Деньги', 'Currency', 'economy', ['bronzeWorking'], ['market', 'colossus']],
    ['engineering', 'Инженерное дело', 'Engineering', 'economy', ['construction'], ['aqueduct']],
    ['shipbuilding', 'Кораблестроение', 'Shipbuilding', 'economy', ['sailing'], ['trireme', 'harbor', 'lighthouse']],
    ['dramaAndPoetry', 'Драма и поэзия', 'Drama and Poetry', 'culture', ['writing'], ['amphitheater']],
  ],
  3: [
    ['chainMail', 'Кольчуга', 'Chain Mail', 'military', ['ironWorking'], ['manAtArms']],
    ['stirrup', 'Стремя', 'Stirrup', 'military', ['horsebackRiding'], ['heavyHorseman']],
    ['crossbow', 'Арбалет', 'Crossbow', 'military', ['compositeBow', 'mathematics'], ['crossbowman']],
    ['mechanics', 'Механика', 'Mechanics', 'knowledge', ['mathematics', 'engineering'], ['mangonel']],
    ['feudalism', 'Феодализм', 'Feudalism', 'knowledge', ['philosophy', 'currency'], ['court']],
    ['heavyPlough', 'Тяжёлый плуг', 'Heavy Plough', 'economy', ['agriculture', 'engineering'], ['mill', 'grandCanal']],
    ['metallurgy', 'Металлургия', 'Metallurgy', 'economy', ['ironWorking'], ['forge']],
    ['seaTrade', 'Морская торговля', 'Sea Trade', 'economy', ['shipbuilding', 'currency'], ['cog']],
    ['monasticism', 'Монашество', 'Monasticism', 'culture', ['philosophy'], ['monastery', 'borobudur']],
    ['theology', 'Богословие', 'Theology', 'culture', ['philosophy', 'dramaAndPoetry'], ['hagiaSophia']],
  ],
  4: [
    ['pikeTactics', 'Пикинёрский строй', 'Pike Tactics', 'military', ['chainMail'], ['pikeman']],
    ['knighthood', 'Рыцарство', 'Knighthood', 'military', ['stirrup', 'feudalism'], ['knight']],
    ['heavyCrossbow', 'Тяжёлый арбалет', 'Heavy Crossbow', 'military', ['crossbow'], ['paviseCrossbowman']],
    ['counterweight', 'Противовес', 'Counterweight', 'military', ['mechanics'], ['trebuchet']],
    ['fortification', 'Фортификация', 'Fortification', 'knowledge', ['feudalism'], ['castle', 'alhambra']],
    ['universities', 'Университеты', 'Universities', 'knowledge', ['monasticism'], ['university']],
    ['astronomy', 'Астрономия', 'Astronomy', 'knowledge', ['mechanics', 'monasticism'], ['angkorWat']],
    ['navigation', 'Навигация', 'Navigation', 'economy', ['seaTrade'], ['carrack']],
    ['guilds', 'Гильдии', 'Guilds', 'economy', ['metallurgy', 'feudalism'], ['guildHall']],
    ['gothicArchitecture', 'Готика', 'Gothic Architecture', 'culture', ['theology'], ['cathedral', 'notreDame']],
  ],
  5: [
    ['gunpowder', 'Порох', 'Gunpowder', 'military', ['counterweight'], ['bombard']],
    ['matchlock', 'Аркебуза', 'Matchlock', 'military', ['heavyCrossbow', 'gunpowder'], ['arquebusier']],
    ['musket', 'Мушкет', 'Musket', 'military', ['pikeTactics', 'matchlock'], ['musketeer']],
    ['caracole', 'Рейтарская тактика', 'Caracole', 'military', ['knighthood', 'gunpowder'], ['reiter']],
    ['bastionFort', 'Бастионная система', 'Bastion Fort', 'knowledge', ['fortification', 'gunpowder'], ['starFort']],
    ['printingPress', 'Книгопечатание', 'Printing Press', 'knowledge', ['universities'], ['printingHouse']],
    ['scientificMethod', 'Научный метод', 'Scientific Method', 'knowledge', ['astronomy', 'printingPress'], []],
    ['oceanNavigation', 'Океанское плавание', 'Ocean Navigation', 'economy', ['navigation', 'astronomy'], ['galleon', 'shipyard']],
    ['banking', 'Банковское дело', 'Banking', 'economy', ['guilds'], ['bank', 'forbiddenCity']],
    ['humanism', 'Гуманизм', 'Humanism', 'culture', ['gothicArchitecture', 'printingPress'], ['tajMahal', 'stPetersBasilica']],
  ],
  6: [
    ['flintlock', 'Кремнёвый замок', 'Flintlock', 'military', ['musket'], ['lineInfantry']],
    ['rifling', 'Нарезной ствол', 'Rifling', 'military', ['matchlock', 'scientificMethod'], ['jaeger']],
    ['cavalryReform', 'Кавалерийская реформа', 'Cavalry Reform', 'military', ['caracole'], ['cuirassier']],
    ['fieldArtillery', 'Полевая артиллерия', 'Field Artillery', 'military', ['gunpowder', 'scientificMethod'], ['fieldCannon']],
    ['militaryScience', 'Военная наука', 'Military Science', 'knowledge', ['bastionFort', 'flintlock'], ['militaryAcademy']],
    ['enlightenment', 'Просвещение', 'Enlightenment', 'knowledge', ['scientificMethod', 'humanism'], ['academy', 'encyclopedie']],
    ['navalTactics', 'Линейная тактика флота', 'Naval Line Tactics', 'economy', ['oceanNavigation'], ['shipOfTheLine', 'greenwichObservatory']],
    ['manufactories', 'Мануфактуры', 'Manufactories', 'economy', ['banking', 'scientificMethod'], ['manufactory']],
    ['economics', 'Политическая экономия', 'Political Economy', 'economy', ['banking'], ['exchange']],
    ['theatre', 'Театральное искусство', 'Theatre', 'culture', ['humanism'], ['theater', 'versailles']],
  ],
};

/** Глубина технологии внутри эпохи (0 — без предпосылок той же эпохи) */
function depthIn(era: Era, id: string, rows: Row[]): number {
  const row = rows.find((r) => r[0] === id);
  if (!row) return 0;
  const same = row[4].filter((r) => rows.some((x) => x[0] === r));
  return same.length === 0 ? 0 : 1 + Math.max(...same.map((r) => depthIn(era, r, rows)));
}

export const TECHS: readonly TechDef[] = ERAS.flatMap((era) =>
  TREE[era].map(([id, ru, en, branch, requires, unlocks]) => ({
    id,
    name: { ru, en },
    era,
    branch,
    cost: Math.round(ERA_TECH_COST[era] * (1 + 0.1 * depthIn(era, id, TREE[era]))),
    requires,
    unlocks,
  })),
);

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECHS.map((t) => [t.id, t]));

/** Технология, открывающая юнит, здание или чудо */
export const TECH_FOR: Record<string, string> = Object.fromEntries(
  TECHS.flatMap((t) => t.unlocks.map((u) => [u, t.id])),
);

/** Технологии, известные всем на старте выбранной длины партии (до первой её эпохи) */
export function startingTechs(length: GameLength): string[] {
  const from = GAME_LENGTHS[length].from;
  return TECHS.filter((t) => t.era < from).map((t) => t.id);
}

/** Эпоха игрока: наибольшая, в которой изучена хотя бы половина технологий; не раньше начальной */
export function eraOf(techs: readonly string[], length: GameLength): Era {
  let era: Era = GAME_LENGTHS[length].from;
  for (const e of ERAS) {
    const all = TECHS.filter((t) => t.era === e);
    if (all.filter((t) => techs.includes(t.id)).length * 2 >= all.length && e > era) era = e;
  }
  return era;
}

/** Можно ли изучать технологию */
export function canResearch(techs: readonly string[], id: string): boolean {
  const t = TECH_BY_ID[id];
  return !!t && !techs.includes(id) && t.requires.every((r) => techs.includes(r));
}
