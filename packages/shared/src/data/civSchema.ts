import { z } from 'zod';
import { CHARGES, DIVISIONS, TINCTURES, type Tincture } from '../heraldry';
import { ARCHETYPES, type CivDef } from './civTypes';

/**
 * Схема файлов `data/civs/*.json`. Используется только тестами и `npm run civs`
 * (в бандл игры zod не попадает). Аннотация `z.ZodType<CivDef>` заставляет компилятор
 * держать схему и TS-типы в согласии.
 */

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/, 'id: латиница в camelCase');
const text = z.object({ ru: z.string().min(1), en: z.string().min(1) }).strict();
const era = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]);
const eras = z.tuple([era, era]).refine(([a, b]) => a <= b, 'eras: начало не позже конца');
const resource = z.enum([
  'food',
  'production',
  'gold',
  'science',
  'culture',
  'influence',
  'wood',
  'stone',
  'iron',
]);
const slot = z.enum(['infantry', 'cavalry', 'ranged', 'siege', 'naval']);
const pct = z.number().int().min(-100).max(200);

const effect = z.discriminatedUnion('k', [
  z.object({ k: z.literal('yield'), res: resource, pct, eras: eras.optional() }).strict(),
  z
    .object({
      k: z.literal('cost'),
      what: z.union([
        z.enum([
          'buildings',
          'units',
          'techs',
          'wonders',
          'settlers',
          'admin',
          'walls',
          'mercenaries',
          'upgrades',
        ]),
        slot,
      ]),
      pct,
      eras: eras.optional(),
    })
    .strict(),
  z
    .object({ k: z.literal('upkeep'), what: z.enum(['units', 'buildings']), pct, eras: eras.optional() })
    .strict(),
  z
    .object({
      k: z.literal('combat'),
      vs: z.union([z.literal('all'), slot]),
      pct,
      mode: z.enum(['attack', 'defense']).optional(),
      eras: eras.optional(),
    })
    .strict(),
  z
    .object({
      k: z.literal('moves'),
      who: z.union([z.enum(['land', 'civilian']), slot]),
      add: z.number().int().min(-2).max(3),
      eras: eras.optional(),
    })
    .strict(),
  z.object({ k: z.literal('vision'), add: z.number().int().min(-2).max(3), eras: eras.optional() }).strict(),
  z
    .object({ k: z.literal('stability'), add: z.number().int().min(-5).max(5), eras: eras.optional() })
    .strict(),
  z.object({ k: z.literal('trade'), pct, eras: eras.optional() }).strict(),
  z.object({ k: z.literal('warWeariness'), pct, eras: eras.optional() }).strict(),
  z.object({ k: z.literal('overextension'), pct, eras: eras.optional() }).strict(),
  z.object({ k: z.literal('rule'), id, eras: eras.optional() }).strict(),
]);

const trait = z.object({ id, name: text, text, effects: z.array(effect).min(1) }).strict();

const stat = z.number().int().min(0);
const unit = z
  .object({
    id,
    name: text,
    text,
    replaces: id,
    stats: z
      .object({
        attack: stat,
        defense: stat,
        hp: stat,
        moves: stat,
        range: stat,
        vision: stat,
        cost: stat,
        upkeep: stat,
      })
      .strict(),
    abilities: z.array(id),
  })
  .strict();

const buildingEffect = z.discriminatedUnion('k', [
  z.object({ k: z.literal('flat'), res: resource, n: z.number().int() }).strict(),
  z.object({ k: z.literal('cityPct'), res: resource, pct }).strict(),
  z.object({ k: z.literal('stability'), n: z.number().int() }).strict(),
  z.object({ k: z.literal('defense'), n: z.number().int() }).strict(),
  z.object({ k: z.literal('xp'), who: z.union([z.literal('all'), slot]), n: z.number().int() }).strict(),
  z.object({ k: z.literal('train'), who: z.union([z.literal('all'), slot]), pct }).strict(),
  z.object({ k: z.literal('tradeRoutes'), n: z.number().int() }).strict(),
  z.object({ k: z.literal('rule'), id }).strict(),
]);

const building = z
  .object({ id, name: text, text, replaces: id, cost: stat, effects: z.array(buildingEffect).min(1) })
  .strict();

const edict = z
  .object({
    id,
    name: text,
    text,
    cooldown: z.number().int().min(5).max(40),
    duration: z.number().int().min(0).max(20),
    effects: z.array(effect),
    instant: z.array(id),
  })
  .strict()
  .refine((e) => e.effects.length + e.instant.length > 0, 'указ без эффектов');

const ai = z
  .object({
    economy: z.number().min(0).max(10),
    science: z.number().min(0).max(10),
    war: z.number().min(0).max(10),
    expansion: z.number().min(0).max(10),
    navy: z.number().min(0).max(10),
    diplomacy: z.number().min(0).max(10),
    edictWhen: z.enum(['war', 'peace', 'growth', 'crisis']),
    targets: z.array(z.enum(['neighbor', 'weakest', 'leader', 'coast', 'rich'])).min(1),
    uniqueUnitUse: z.enum(['spearhead', 'defense', 'raids', 'siege', 'escort', 'sea']),
  })
  .strict();

const leader = z
  .object({
    id,
    name: text,
    years: text,
    title: text,
    archetypes: z.array(z.enum(ARCHETYPES)).min(1).max(2),
    peak: eras,
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    history: text,
    bonus: trait,
    penalty: trait.optional(),
    edict,
    uniqueUnit: unit.optional(),
    uniqueBuilding: building.optional(),
    goodAgainst: text,
    weakAgainst: text,
    ai: ai.optional(),
    lines: z.object({ greeting: text, war: text, peace: text, defeat: text }).strict().optional(),
  })
  .strict();

const event = z
  .object({
    id,
    title: text,
    text,
    eras,
    options: z
      .array(
        z.object({ text, effects: z.array(effect).min(1), turns: z.number().int().min(0).max(30) }).strict(),
      )
      .min(2)
      .max(3),
  })
  .strict();

const tincture = z.enum(Object.keys(TINCTURES) as Tincture[]);
const arms = z
  .object({
    field: tincture,
    second: tincture,
    division: z.enum(DIVISIONS),
    charge: z.enum(CHARGES),
    chargeTincture: tincture,
  })
  .strict();

export const CivSchema = z
  .object({
    $schema: z.string().optional(),
    id,
    name: text,
    color: z.string().regex(/^#[0-9a-f]{6}$/),
    arms,
    history: text,
    bonuses: z.tuple([trait, trait]),
    penalty: trait,
    uniqueUnit: unit,
    uniqueBuilding: building,
    leaders: z.array(leader).min(1).max(3),
    events: z.array(event).min(3).max(5).optional(),
  })
  .strict();

// Тип, выведенный из схемы, обязан присваиваться CivDef — иначе ошибка компиляции
export type CivFile = z.infer<typeof CivSchema>;
const _check = (f: CivFile): CivDef => f;
void _check;
