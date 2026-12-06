import { describe, expect, it } from 'vitest';
import {
  ANGLES,
  FX,
  HERO,
  Sim,
  TRIG_ONE,
  defaultMatch,
  icos,
  isin,
  kingAura,
  type KingInput,
  type TimedCommand,
  type UnitTypeId,
} from '../src';

/** Король на открытом месте против n врагов одного типа, бой на автопилоте */
function duel(n: number, type: UnitTypeId, seed = 'duel') {
  const s = defaultMatch(seed);
  s.mapSize = 'tiny';
  s.kingDeath = 'defeat';
  const sim = Sim.create(s);
  sim.state.units = sim.state.units.filter((u) => u.hero);
  const fresh = new Sim(sim.state, sim.map);
  const p = fresh.state.players[0]!;
  const k = fresh.unit(p.king)!;
  k.hero!.autopilot = 'keep';
  // Враги кучкой в двух тайлах перед королём (там, где стояла его армия — ровное место)
  const fx = icos(k.facing);
  const fy = isin(k.facing);
  for (let i = 0; i < n; i++) {
    const a = 2 * FX + (i % 4) * 100;
    const b = (Math.floor(i / 4) - 1) * 150;
    fresh.spawn(
      1,
      type,
      k.x + Math.trunc((a * fx - b * fy) / TRIG_ONE),
      k.y + Math.trunc((a * fy + b * fx) / TRIG_ONE),
    );
  }
  for (let t = 0; t < 3000; t++) {
    fresh.step();
    if (k.dead) return 'lose';
    if (!fresh.state.units.some((u) => u.owner === 1 && !u.hero && !u.dead)) return 'win';
  }
  return 'draw';
}

const input = (p: Partial<KingInput>): KingInput => ({
  moveDir: 0,
  moveMag: 0,
  facing: 0,
  sprint: false,
  attack: 0,
  block: false,
  dodge: false,
  ...p,
});

describe('король: баланс героя (D8)', () => {
  it('побеждает 3–5 обычных бойцов', () => {
    expect(duel(3, 'spearman')).toBe('win');
    expect(duel(5, 'spearman')).toBe('win');
    expect(duel(3, 'swordsman')).toBe('win');
  });
  it('но не отряд', () => {
    expect(duel(12, 'spearman')).toBe('lose');
    expect(duel(12, 'swordsman')).toBe('lose');
    expect(duel(6, 'knight')).toBe('lose');
  });
});

describe('король: ручное управление', () => {
  function manual() {
    const s = defaultMatch('manual');
    s.mapSize = 'tiny';
    const base = Sim.create(s);
    // Без армий: в поединке только король и те, кого добавит тест
    base.state.units = base.state.units.filter((u) => u.hero);
    const sim = new Sim(base.state, base.map);
    const k = sim.unit(sim.state.players[0]!.king)!;
    sim.step([{ tick: 0, player: 0, cmd: { type: 'kingControl', manual: true } }]);
    return { sim, k };
  }

  it('идёт по вводу и тратит выносливость на бег', () => {
    const { sim, k } = manual();
    const x0 = k.x;
    for (let i = 0; i < 20; i++)
      sim.step([
        {
          tick: sim.state.tick,
          player: 0,
          cmd: { type: 'king', input: input({ moveMag: 255, sprint: true }) },
        },
      ]);
    expect(k.x).toBeGreaterThan(x0 + FX);
    expect(k.hero!.stamina).toBeLessThan(HERO.staminaMax);
  });

  it('блок гасит урон спереди, парирование — целиком, уклонение даёт неуязвимость', () => {
    const { sim, k } = manual();
    const foe = sim.spawn(1, 'swordsman', k.x + FX, k.y);
    const front = 0; // враг справа (+x), король смотрит туда же
    sim.step([
      {
        tick: sim.state.tick,
        player: 0,
        cmd: { type: 'king', input: input({ facing: front, block: true }) },
      },
    ]);
    for (let i = 0; i < 10; i++) sim.step();
    const hp = k.hp;
    sim.hurt(k, 50, foe, front);
    expect(hp - k.hp).toBe(10); // 20% от 50
    // Свежий блок — парирование
    sim.step([
      {
        tick: sim.state.tick,
        player: 0,
        cmd: { type: 'king', input: input({ facing: front, block: false }) },
      },
    ]);
    sim.step([
      {
        tick: sim.state.tick,
        player: 0,
        cmd: { type: 'king', input: input({ facing: front, block: true }) },
      },
    ]);
    const hp2 = k.hp;
    sim.hurt(k, 50, foe, front);
    expect(k.hp).toBe(hp2);
    expect(foe.cd).toBeGreaterThanOrEqual(HERO.stunTicks - 1);
    // Удар в спину блоком не гасится
    const hp3 = k.hp;
    sim.hurt(k, 50, foe, ANGLES / 2);
    expect(hp3 - k.hp).toBe(50);
    // Уклонение
    sim.step([{ tick: sim.state.tick, player: 0, cmd: { type: 'king', input: input({ dodge: true }) } }]);
    const hp4 = k.hp;
    sim.hurt(k, 50, foe, ANGLES / 2);
    expect(k.hp).toBe(hp4);
  });

  it('удар задевает врагов перед королём, сильный — сбивает с ног', () => {
    const { sim, k } = manual();
    const a = sim.spawn(1, 'spearman', k.x + Math.round(FX * 0.8), k.y);
    const behind = sim.spawn(1, 'spearman', k.x - Math.round(FX * 0.8), k.y);
    sim.step([{ tick: sim.state.tick, player: 0, cmd: { type: 'king', input: input({ attack: 2 }) } }]);
    for (let i = 0; i < 20; i++) sim.step();
    expect(a.hp).toBeLessThan(100);
    expect(behind.hp).toBe(100);
  });

  it('аура: бойцы рядом с королём бьют сильнее', () => {
    const { sim, k } = manual();
    const near = sim.spawn(0, 'spearman', k.x + FX, k.y);
    // kingAura — внутренняя функция урона; проверяем через экспорт
    return import('../src').then(({ kingAura }) => {
      expect(kingAura(sim, near)).toBe(HERO.auraBonus);
      near.x = k.x + 30 * FX;
      expect(kingAura(sim, near)).toBe(1);
    });
  });
});

describe('детерминизм (раздел 16)', () => {
  it('10 000 тиков с вводом короля дважды дают один хэш', () => {
    const run = () => {
      const s = defaultMatch('det10k');
      s.mapSize = 'tiny';
      const sim = Sim.create(s);
      const cmds = (t: number): TimedCommand[] => {
        const out: TimedCommand[] = [];
        if (t === 0) out.push({ tick: t, player: 0, cmd: { type: 'kingControl', manual: true } });
        if (t === 10) {
          const units = sim.state.units.filter((u) => u.owner === 1 && !u.hero).map((u) => u.id);
          const p = sim.state.players[0]!;
          out.push({
            tick: t,
            player: 1,
            cmd: { type: 'move', units, x: p.keepX * FX, y: p.keepY * FX + 6 * FX, attack: true },
          });
        }
        // Ввод короля меняется по детерминированному «сценарию»
        const phase = Math.floor(t / 37);
        out.push({
          tick: t,
          player: 0,
          cmd: {
            type: 'king',
            input: input({
              moveDir: (phase * 611) % ANGLES,
              moveMag: phase % 3 ? 255 : 0,
              facing: (phase * 977) % ANGLES,
              sprint: phase % 5 === 0,
              attack: t % 23 === 0 ? 1 : t % 61 === 0 ? 2 : 0,
              block: phase % 7 === 3,
              dodge: t % 97 === 0,
            }),
          },
        });
        return out;
      };
      for (let t = 0; t < 10000; t++) sim.step(cmds(t));
      return sim.hash();
    };
    expect(run()).toBe(run());
  }, 60000);
});

describe('король: конь, клич, отдых', () => {
  function solo() {
    const s = defaultMatch('actions');
    s.mapSize = 'tiny';
    const sim = Sim.create(s);
    const k = sim.unit(sim.state.players[0]!.king)!;
    sim.step([{ tick: 0, player: 0, cmd: { type: 'kingControl', manual: true } }]);
    return { sim, k };
  }
  const run = (sim: Sim, n: number) => {
    const k = sim.unit(sim.state.players[0]!.king)!;
    const x0 = k.x;
    for (let i = 0; i < n; i++)
      sim.step([{ tick: sim.state.tick, player: 0, cmd: { type: 'king', input: input({ moveMag: 255 }) } }]);
    return k.x - x0;
  };

  it('верхом король быстрее, но не блокирует', () => {
    const a = solo();
    const foot = run(a.sim, 20);
    const b = solo();
    b.sim.step([{ tick: b.sim.state.tick, player: 0, cmd: { type: 'kingAction', action: 'mount' } }]);
    for (let i = 0; i < HERO.mountTicks + 1; i++) b.sim.step();
    expect(b.k.hero!.mounted).toBe(true);
    const horse = run(b.sim, 20);
    expect(horse).toBeGreaterThan(foot * 1.5);
    b.sim.step([{ tick: b.sim.state.tick, player: 0, cmd: { type: 'king', input: input({ block: true }) } }]);
    expect(b.k.hero!.block).toBe(false);
  });

  it('клич усиливает ауру и уходит на перезарядку', () => {
    const { sim, k } = solo();
    const near = sim.spawn(0, 'spearman', k.x + 12 * FX, k.y);
    expect(kingAura(sim, near)).toBe(1);
    expect(sim.apply(0, { type: 'kingAction', action: 'rally' })).toMatchObject({ ok: true });
    expect(kingAura(sim, near)).toBe(HERO.rallyBonus);
    expect(sim.apply(0, { type: 'kingAction', action: 'rally' })).toMatchObject({ ok: false });
  });

  it('отдых лечит только у крепости', () => {
    const { sim, k } = solo();
    const p = sim.state.players[0]!;
    k.hp = 100;
    k.x = p.keepX * FX + 20 * FX;
    expect(sim.apply(0, { type: 'kingAction', action: 'rest' })).toMatchObject({ ok: false });
    k.x = p.keepX * FX + 3 * FX;
    k.y = p.keepY * FX;
    expect(sim.apply(0, { type: 'kingAction', action: 'rest' })).toMatchObject({ ok: true });
    expect(k.hp).toBeGreaterThan(100);
  });
});
