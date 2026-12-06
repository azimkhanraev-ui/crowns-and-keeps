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

describe('королевства', () => {
  it('у каждого королевства есть все тексты на обоих языках', async () => {
    const { KINGDOMS, KINGDOM_TEXT_FIELDS } = await import('../src');
    expect(KINGDOMS.length).toBeGreaterThanOrEqual(8);
    for (const k of KINGDOMS)
      for (const f of KINGDOM_TEXT_FIELDS) {
        expect(DICTS.ru[`kingdom.${k.id}.${f}`]).toBeTruthy();
        expect(DICTS.en[`kingdom.${k.id}.${f}`]).toBeTruthy();
      }
  });
});
