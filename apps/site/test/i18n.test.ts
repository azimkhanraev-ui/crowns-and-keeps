import { describe, expect, it } from 'vitest';
import { ru } from '../src/i18n/ru';
import { en } from '../src/i18n/en';

describe('словари сайта', () => {
  it('ru и en содержат одинаковые ключи', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ru).sort());
  });
  it('нет пустых строк', () => {
    for (const d of [ru, en]) for (const [k, v] of Object.entries(d)) expect(v.trim(), k).not.toBe('');
  });
});
