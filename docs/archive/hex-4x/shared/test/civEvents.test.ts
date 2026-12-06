import { describe, expect, it } from 'vitest';
import {
  CIVS,
  EVENT_GAP,
  LINE_KEYS,
  applyCommand,
  botEventChoice,
  createGame,
  defaultSettings,
  findEvent,
  hashValue,
  migrateState,
  resolveTurn,
  type GameState,
} from '../src';

function game(seed = 'events', freq: 'off' | 'frequent' = 'frequent'): GameState {
  const s = defaultSettings(seed);
  s.eventFrequency = freq;
  s.players[0] = { ...s.players[0]!, civId: 'rome', leaderId: 'caesar' };
  return createGame(s);
}

/** Прокрутка ходов: человек подтверждает события первым вариантом */
function play(st: GameState, turns: number): string[] {
  const keys: string[] = [];
  for (let i = 0; i < turns; i++) {
    if (st.players[0]!.pendingEvent) applyCommand(st, 0, { type: 'chooseEvent', option: 0 });
    for (const e of resolveTurn(st)) keys.push(e.key);
  }
  return keys;
}

describe('данные C4', () => {
  it('у каждого правителя подсказки ИИ и все реплики, у каждой державы 3–5 событий', () => {
    for (const civ of CIVS) {
      expect(civ.events?.length, civ.id).toBeGreaterThanOrEqual(3);
      for (const l of civ.leaders) {
        expect(l.ai, l.id).toBeDefined();
        for (const k of LINE_KEYS) expect(l.lines?.[k]?.ru, `${l.id}.${k}`).toBeTruthy();
      }
    }
  });

  it('бот выбирает вариант по своим весам', () => {
    const ev = findEvent('rome', 'triumph')!;
    const warlike = { economy: 1, science: 1, war: 10, expansion: 1, navy: 1, diplomacy: 1 } as const;
    const peaceful = { ...warlike, war: 1, diplomacy: 10 };
    const rest = { edictWhen: 'war', targets: ['neighbor'], uniqueUnitUse: 'spearhead' } as const;
    expect(botEventChoice(ev, { ...warlike, ...rest, targets: [...rest.targets] })).toBe(1);
    expect(botEventChoice(ev, { ...peaceful, ...rest, targets: [...rest.targets] })).toBe(0);
  });
});

describe('события в партии', () => {
  it('случаются, детерминированы и не чаще раза в EVENT_GAP ходов', () => {
    const a = game();
    const b = game();
    const keysA = play(a, 120);
    play(b, 120);
    expect(hashValue(a)).toBe(hashValue(b));
    expect(keysA.filter((k) => k.startsWith('event.civEvent')).length).toBeGreaterThan(0);
    for (const p of a.players) expect(p.lastEventTurn === 0 || p.lastEventTurn >= EVENT_GAP).toBe(true);
  });

  it('при «off» событий нет; основной поток случайности не меняется от частоты событий', () => {
    const off = game('same', 'off');
    const on = game('same', 'frequent');
    expect(play(off, 60)).not.toContain('event.civEvent');
    play(on, 60);
    expect(on.rng).toEqual(off.rng);
  });

  it('выбор человека даёт модификатор на N ходов, потом он снимается', () => {
    const st = game();
    const p = st.players[0]!;
    p.pendingEvent = 'triumph';
    expect(applyCommand(st, 0, { type: 'chooseEvent', option: 5 })).toMatchObject({ ok: false });
    const r = applyCommand(st, 0, { type: 'chooseEvent', option: 1 });
    expect(r.ok).toBe(true);
    expect(p.pendingEvent).toBeNull();
    const m = p.modifiers[0]!;
    expect(m.source).toBe('event:triumph');
    expect(applyCommand(st, 0, { type: 'chooseEvent', option: 0 })).toMatchObject({
      ok: false,
      error: 'error.noEvent',
    });
    st.settings.eventFrequency = 'off';
    while (st.turn < m.until) resolveTurn(st);
    expect(p.modifiers).toHaveLength(0);
  });

  it('сохранение версии 2 получает поля событий', () => {
    const st = game();
    const old = JSON.parse(JSON.stringify(st)) as Record<string, unknown> & {
      players: Record<string, unknown>[];
    };
    old.version = 2;
    for (const p of old.players) {
      delete p.pendingEvent;
      delete p.modifiers;
      delete p.lastEventTurn;
    }
    const m = migrateState(old);
    expect(m.players[0]).toMatchObject({ pendingEvent: null, modifiers: [], lastEventTurn: 0 });
  });
});
