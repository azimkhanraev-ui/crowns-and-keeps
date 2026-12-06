import type { CivDef } from '../civTypes';
import franks from './franks.json';
import nords from './nords.json';
import byzantium from './byzantium.json';
import mongols from './mongols.json';
import england from './england.json';
import empire from './empire.json';
import caliphate from './caliphate.json';
import rus from './rus.json';
import venice from './venice.json';
import rome from './rome.json';
import macedon from './macedon.json';
import persia from './persia.json';
import carthage from './carthage.json';
import egypt from './egypt.json';
import china from './china.json';
import timurids from './timurids.json';
import ottomans from './ottomans.json';
import mughals from './mughals.json';
import spain from './spain.json';
import japan from './japan.json';
import sweden from './sweden.json';
import russia from './russia.json';
import france from './france.json';
import prussia from './prussia.json';

/**
 * Все державы. Новый файл `<id>.json` нужно подключить здесь — тест проверяет,
 * что подключены все файлы папки. Схема и бюджет проверяются тестами и `npm run civs`.
 */
export const CIVS: readonly CivDef[] = [
  franks,
  nords,
  byzantium,
  mongols,
  england,
  empire,
  caliphate,
  rus,
  venice,
  rome,
  macedon,
  persia,
  carthage,
  egypt,
  china,
  timurids,
  ottomans,
  mughals,
  spain,
  japan,
  sweden,
  russia,
  france,
  prussia,
] as unknown as CivDef[];
