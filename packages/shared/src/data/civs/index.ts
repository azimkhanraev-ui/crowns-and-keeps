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
] as unknown as CivDef[];
