import type { CoatOfArms } from '../heraldry';

/**
 * Королевства. Названия и описания — в i18n (`kingdom.<id>.*`), числа бонусов
 * добавляются на этапе M5 в поле `effects`. Гербы оригинальные.
 */
export interface KingdomDef {
  id: string;
  arms: CoatOfArms;
  /** Основной цвет знамени */
  color: number;
  /** Подходит новичкам */
  beginnerFriendly: boolean;
  uniqueUnit: string;
  uniqueBuilding: string;
  /** Королевский указ доступен раз в N ходов */
  edictCooldown: number;
}

export const KINGDOMS: readonly KingdomDef[] = [
  {
    id: 'franks',
    arms: { field: 'azure', second: 'or', division: 'plain', charge: 'crown', chargeTincture: 'or' },
    color: 0x1f4e9c,
    beginnerFriendly: true,
    uniqueUnit: 'paladin',
    uniqueBuilding: 'tourneyField',
    edictCooldown: 12,
  },
  {
    id: 'nords',
    arms: { field: 'sable', second: 'argent', division: 'plain', charge: 'ship', chargeTincture: 'argent' },
    color: 0x37474f,
    beginnerFriendly: false,
    uniqueUnit: 'berserker',
    uniqueBuilding: 'longhouse',
    edictCooldown: 10,
  },
  {
    id: 'byzantium',
    arms: { field: 'purpure', second: 'or', division: 'cross', charge: 'none', chargeTincture: 'or' },
    color: 0x5e2a84,
    beginnerFriendly: true,
    uniqueUnit: 'cataphract',
    uniqueBuilding: 'hippodrome',
    edictCooldown: 12,
  },
  {
    id: 'horde',
    arms: { field: 'or', second: 'gules', division: 'plain', charge: 'horse', chargeTincture: 'gules' },
    color: 0xd4a017,
    beginnerFriendly: false,
    uniqueUnit: 'khanArcher',
    uniqueBuilding: 'kurultai',
    edictCooldown: 10,
  },
  {
    id: 'england',
    arms: { field: 'gules', second: 'or', division: 'chief', charge: 'bow', chargeTincture: 'or' },
    color: 0xa8201a,
    beginnerFriendly: true,
    uniqueUnit: 'yeoman',
    uniqueBuilding: 'archersGuild',
    edictCooldown: 12,
  },
  {
    id: 'empire',
    arms: { field: 'or', second: 'sable', division: 'quarterly', charge: 'mullet', chargeTincture: 'gules' },
    color: 0x1f1b1a,
    beginnerFriendly: false,
    uniqueUnit: 'landsknecht',
    uniqueBuilding: 'imperialDiet',
    edictCooldown: 14,
  },
  {
    id: 'caliphate',
    arms: { field: 'vert', second: 'argent', division: 'plain', charge: 'book', chargeTincture: 'argent' },
    color: 0x2e6b30,
    beginnerFriendly: true,
    uniqueUnit: 'mamluk',
    uniqueBuilding: 'houseOfWisdom',
    edictCooldown: 12,
  },
  {
    id: 'rus',
    arms: { field: 'gules', second: 'argent', division: 'plain', charge: 'axe', chargeTincture: 'argent' },
    color: 0x8e1b1b,
    beginnerFriendly: true,
    uniqueUnit: 'druzhinnik',
    uniqueBuilding: 'ostrog',
    edictCooldown: 12,
  },
  {
    id: 'venice',
    arms: { field: 'azure', second: 'argent', division: 'fess', charge: 'key', chargeTincture: 'or' },
    color: 0x00838f,
    beginnerFriendly: false,
    uniqueUnit: 'galleass',
    uniqueBuilding: 'arsenal',
    edictCooldown: 10,
  },
];

export const KINGDOM_TEXT_FIELDS = [
  'name',
  'motto',
  'bonus1',
  'bonus2',
  'penalty',
  'unit',
  'building',
  'edict',
] as const;
