import { useState } from 'preact/hooks';
import {
  DIFFICULTIES,
  GAME_LENGTH_IDS,
  GAME_LENGTHS,
  KING_DEATH,
  MAP_SIZE_IDS,
  MAP_SIZES,
  MAP_TYPES,
  PERSONALITIES,
  START_CASTLES,
  START_RESOURCES,
  defaultMatch,
  findCiv,
  findLeader,
  loc,
  maxBots,
  picksFor,
  resolveChoices,
  type MatchSettings,
  type PlayerSlot,
} from '@ck/shared';
import { lang, t } from '../i18n';
import { screen } from './App';
import { CivArms, CivPicker, Portrait } from './CivPicker';
import { PLAYER_COLORS } from '../render/palette';

const SAVED = 'ck.skirmish';
const randomSeed = () => Math.random().toString(36).slice(2, 8);

function load(): MatchSettings {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? '') as MatchSettings;
    if (s && Array.isArray(s.players) && s.players.length >= 2)
      return { ...defaultMatch(randomSeed()), ...s };
  } catch {
    /* первая партия */
  }
  return defaultMatch(randomSeed());
}

const hexColor = (i: number) => `#${PLAYER_COLORS[i % PLAYER_COLORS.length]!.toString(16).padStart(6, '0')}`;

function botSlot(i: number): PlayerSlot {
  return {
    name: `${t('setup.bot')} ${i}`,
    isHuman: false,
    civId: 'random',
    leaderId: 'random',
    color: i % PLAYER_COLORS.length,
    team: 0,
    difficulty: 'knight',
    personality: 'random',
  };
}

/** Настройка скирмиша: карта, боты, держава игрока, правила партии */
export function SkirmishScreen() {
  const [s, setS] = useState<MatchSettings>(load);
  const [picking, setPicking] = useState(false);
  const set = (p: Partial<MatchSettings>) => setS((v) => ({ ...v, ...p }));
  const setPlayer = (i: number, p: Partial<PlayerSlot>) =>
    setS((v) => ({ ...v, players: v.players.map((x, k) => (k === i ? { ...x, ...p } : x)) }));
  const bots = s.players.length - 1;
  const setBots = (n: number) =>
    setS((v) => {
      const players = v.players.slice(0, n + 1);
      while (players.length < n + 1) players.push(botSlot(players.length));
      return { ...v, players };
    });
  const me = s.players[0]!;
  const myCiv = findCiv(me.civId);
  const myLeader = myCiv && findLeader(me.civId, me.leaderId);
  const civs = picksFor(s.eras);
  const civIds = [...new Set(civs.map((p) => p.civ.id))];

  const start = () => {
    // Случайные державы и правители разрешаются при старте детерминированно по seed
    const choices = resolveChoices(s.players, s.seed, s.eras);
    const settings: MatchSettings = {
      ...s,
      players: s.players.map((p, i) => ({ ...p, ...choices[i]! })),
    };
    localStorage.setItem(SAVED, JSON.stringify(s));
    screen.value = { id: 'game', settings };
  };

  return (
    <div class="menu-screen">
      <div class="parchment menu-card setup">
        <h2 class="title">{t('menu.skirmish')}</h2>
        <div class="setup-grid">
          <section>
            <h3>{t('setup.map')}</h3>
            <label class="field">
              <span>{t('setup.mapSize')}</span>
              <select
                value={s.mapSize}
                onChange={(e) => {
                  const size = (e.target as HTMLSelectElement).value as MatchSettings['mapSize'];
                  set({ mapSize: size });
                  if (bots > maxBots(size)) setBots(maxBots(size));
                }}
              >
                {MAP_SIZE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {t(`mapSize.${id}`)} — {MAP_SIZES[id].tiles}×{MAP_SIZES[id].tiles}
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>{t('setup.mapType')}</span>
              <select
                value={s.mapType}
                onChange={(e) =>
                  set({ mapType: (e.target as HTMLSelectElement).value as MatchSettings['mapType'] })
                }
              >
                {MAP_TYPES.map((id) => (
                  <option key={id} value={id}>
                    {t(`mapType.${id}`)}
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>{t('setup.seed')}</span>
              <span class="row">
                <input
                  type="text"
                  value={s.seed}
                  maxLength={24}
                  onInput={(e) => set({ seed: (e.target as HTMLInputElement).value })}
                />
                <button
                  class="btn small secondary"
                  title={t('setup.newSeed')}
                  onClick={() => set({ seed: randomSeed() })}
                >
                  ⚄
                </button>
              </span>
            </label>
            <label class="field">
              <span>{t('setup.eras')}</span>
              <select
                value={s.eras}
                onChange={(e) => {
                  const eras = (e.target as HTMLSelectElement).value as MatchSettings['eras'];
                  set({ eras });
                  setPlayer(0, { civId: 'random', leaderId: 'random' });
                }}
              >
                {GAME_LENGTH_IDS.map((id) => (
                  <option key={id} value={id}>
                    {loc(GAME_LENGTHS[id].name, lang.value)}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section>
            <h3>{t('setup.you')}</h3>
            <div class="civ-choice">
              {myCiv && myLeader ? (
                <>
                  <Portrait civ={myCiv} leader={myLeader} size={64} />
                  <CivArms civ={myCiv} size={40} />
                  <div>
                    <b>{loc(myLeader.name, lang.value)}</b>
                    <div class="dim">{loc(myCiv.name, lang.value)}</div>
                  </div>
                </>
              ) : (
                <div>
                  <b>{t('setup.randomCiv')}</b>
                </div>
              )}
              <button class="btn small" onClick={() => setPicking(true)}>
                {t('setup.chooseCiv')}
              </button>
            </div>
            <label class="field">
              <span>{t('setup.color')}</span>
              <Colors value={me.color} onChange={(color) => setPlayer(0, { color })} />
            </label>
            <label class="field">
              <span>{t('setup.kingDeath')}</span>
              <select
                value={s.kingDeath}
                onChange={(e) =>
                  set({ kingDeath: (e.target as HTMLSelectElement).value as MatchSettings['kingDeath'] })
                }
              >
                {KING_DEATH.map((id) => (
                  <option key={id} value={id}>
                    {t(`kingDeath.${id}`)}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section>
            <h3>{t('setup.rules')}</h3>
            <label class="field">
              <span>{t('setup.startResources')}</span>
              <select
                value={s.startResources}
                onChange={(e) =>
                  set({
                    startResources: (e.target as HTMLSelectElement).value as MatchSettings['startResources'],
                  })
                }
              >
                {START_RESOURCES.map((id) => (
                  <option key={id} value={id}>
                    {t(`startResources.${id}`)}
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>{t('setup.startCastle')}</span>
              <select
                value={s.startCastle}
                onChange={(e) =>
                  set({ startCastle: (e.target as HTMLSelectElement).value as MatchSettings['startCastle'] })
                }
              >
                {START_CASTLES.map((id) => (
                  <option key={id} value={id}>
                    {t(`startCastle.${id}`)}
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>{t('setup.peace')}</span>
              <span class="row">
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={s.peaceSeconds / 60}
                  onInput={(e) => set({ peaceSeconds: Number((e.target as HTMLInputElement).value) * 60 })}
                />
                <span class="num">{s.peaceSeconds / 60}</span>
              </span>
            </label>
            <label class="field">
              <span>{t('setup.speed')}</span>
              <select
                value={s.speed}
                onChange={(e) => set({ speed: Number((e.target as HTMLSelectElement).value) })}
              >
                {[0.5, 1, 1.5, 2].map((v) => (
                  <option key={v} value={v}>
                    ×{v}
                  </option>
                ))}
              </select>
            </label>
            <div class="victories">
              {(['fog', 'weather', 'events'] as const).map((k) => (
                <label key={k} class="check">
                  <input type="checkbox" checked={s[k]} onChange={() => set({ [k]: !s[k] })} />
                  {t(`setup.${k}`)}
                </label>
              ))}
            </div>
            <div class="victories">
              <span>{t('setup.victory')}</span>
              {(['lord', 'domination', 'gold', 'time'] as const).map((k) => (
                <label key={k} class="check">
                  <input
                    type="checkbox"
                    checked={s.victory[k]}
                    onChange={() => set({ victory: { ...s.victory, [k]: !s.victory[k] } })}
                  />
                  {t(`victory.${k}`)}
                </label>
              ))}
            </div>
          </section>

          <section class="bots">
            <h3>
              <span>{t('setup.bots')}</span>
              <span class="row">
                <input
                  type="range"
                  min={1}
                  max={maxBots(s.mapSize)}
                  value={bots}
                  onInput={(e) => setBots(Number((e.target as HTMLInputElement).value))}
                />
                <span class="num">{bots}</span>
              </span>
            </h3>
            <div class="bot-list">
              {s.players.slice(1).map((p, k) => {
                const i = k + 1;
                return (
                  <div class="bot-row" key={i}>
                    <span class="swatch" style={{ background: hexColor(p.color) }} />
                    <select
                      value={p.civId}
                      title={t('setup.civ')}
                      onChange={(e) =>
                        setPlayer(i, { civId: (e.target as HTMLSelectElement).value, leaderId: 'random' })
                      }
                    >
                      <option value="random">{t('setup.randomCiv')}</option>
                      {civIds.map((id) => (
                        <option key={id} value={id}>
                          {loc(findCiv(id)!.name, lang.value)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={p.difficulty}
                      title={t('setup.difficulty')}
                      onChange={(e) =>
                        setPlayer(i, {
                          difficulty: (e.target as HTMLSelectElement).value as PlayerSlot['difficulty'],
                        })
                      }
                    >
                      {DIFFICULTIES.map((d) => (
                        <option key={d} value={d}>
                          {t(`difficulty.${d}`)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={p.personality}
                      title={t('setup.personality')}
                      onChange={(e) =>
                        setPlayer(i, {
                          personality: (e.target as HTMLSelectElement).value as PlayerSlot['personality'],
                        })
                      }
                    >
                      {PERSONALITIES.map((d) => (
                        <option key={d} value={d}>
                          {t(`personality.${d}`)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={p.team}
                      title={t('setup.team')}
                      onChange={(e) => setPlayer(i, { team: Number((e.target as HTMLSelectElement).value) })}
                    >
                      <option value={0}>{t('setup.noTeam')}</option>
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {t('setup.teamN', { n })}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
        <div class="row">
          <button class="btn secondary" onClick={() => (screen.value = { id: 'menu' })}>
            {t('menu.back')}
          </button>
          <button class="btn" onClick={start}>
            {t('setup.start')}
          </button>
        </div>
      </div>
      {picking && (
        <CivPicker
          length={s.eras}
          disabled={
            new Set(
              s.players
                .slice(1)
                .filter((b) => b.civId !== 'random')
                .map((b) => b.civId),
            )
          }
          onPick={(civId, leaderId) => {
            setPlayer(0, { civId, leaderId });
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

function Colors({ value, onChange }: { value: number; onChange(i: number): void }) {
  return (
    <span class="row colors">
      {PLAYER_COLORS.slice(0, 8).map((_, i) => (
        <button
          key={i}
          class={`swatch-btn${i === value ? ' on' : ''}`}
          style={{ background: hexColor(i) }}
          aria-label={`${i + 1}`}
          onClick={(e) => {
            e.preventDefault();
            onChange(i);
          }}
        />
      ))}
    </span>
  );
}
