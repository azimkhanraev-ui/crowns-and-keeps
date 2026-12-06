import { describe, expect, it } from 'vitest';
import { DICTS, RESOURCES, TERRAINS, translate } from '../src';

describe('i18n', () => {
  it('ru и en содержат одинаковые ключи', () => {
    expect(Object.keys(DICTS.en).sort()).toEqual(Object.keys(DICTS.ru).sort());
  });

  it('у каждой местности и ресурса есть название', () => {
    for (const tr of TERRAINS) expect(DICTS.ru[`terrain.${tr.id}`]).toBeTruthy();
    for (const r of RESOURCES) expect(DICTS.ru[`resource.${r.id}`]).toBeTruthy();
  });

  it('подстановка параметров', () => {
    expect(translate('ru', 'event.newYear', { year: 1004 })).toBe('Наступил 1004 год');
  });
});

describe('державы', () => {
  it('у каждой державы и правителя есть тексты на обоих языках', async () => {
    const { CIVS } = await import('../src');
    const texts = (o: unknown): void => {
      if (o && typeof o === 'object') {
        if ('ru' in o && 'en' in o) {
          expect((o as { ru: string }).ru.trim()).not.toBe('');
          expect((o as { en: string }).en.trim()).not.toBe('');
        } else for (const v of Object.values(o)) texts(v);
      }
    };
    expect(CIVS.length).toBeGreaterThanOrEqual(9);
    for (const c of CIVS) texts(c);
  });
});
