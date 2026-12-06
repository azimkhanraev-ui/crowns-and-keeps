import { useState } from 'preact/hooks';
import {
  BOT_LIMITS,
  CUSTOM_MAP_LIMITS,
  DIFFICULTIES,
  MAP_SIZES,
  PERSONALITIES,
  VICTORY_TYPES,
  WORLD_TYPES,
  defaultSettings,
  isHeavyGame,
  ERA_ROMAN,
  GAME_LENGTHS,
  GAME_LENGTH_IDS,
  loc,
  migrateSettings,
  picksFor,
  suggestedMaxPlayers,
  validateSettings,
  type Difficulty,
  type EventFrequency,
  type GameLength,
  type GameSettings,
  type MapSizeId,
  type Personality,
  type PlayerSetup,
  type WorldType,
} from '@ck/shared';
import { lang, t } from '../i18n';
import { screen } from './App';
import { busy, newGame } from '../game/store';
import { CivArms, CivPicker, Portrait } from './CivPicker';
import { findCiv, findLeader } from '@ck/shared';

const SIZE_IDS: MapSizeId[] = ['tiny', 'small', 'medium', 'large', 'huge', 'custom'];
const FREQS: EventFrequency[] = ['off', 'rare', 'normal', 'frequent'];

function randomSeed(): string {
  const syll = [
    'ar',
    'bel',
    'cor',
    'dun',
    'el',
    'fal',
    'gar',
    'hel',
    'ir',
    'kor',
    'lin',
    'mor',
    'nor',
    'os',
    'ran',
    'sil',
    'tor',
    'val',
  ];
  let s = '';
  for (let i = 0; i < 3; i++) s += syll[Math.floor(Math.random() * syll.length)];
  return s + '-' + Math.floor(Math.random() * 1000);
}

function makeBot(i: number, difficulty: Difficulty = 'knight'): PlayerSetup {
  return {
    name: `${t('setup.botName')} ${i}`,
    civId: 'random',
    leaderId: 'random',
    isHuman: false,
    difficulty,
    personality: 'random',
  };
}

const SAVED_KEY = 'ck.lastSettings';

function initialSettings(): GameSettings {
  const raw = localStorage.getItem(SAVED_KEY);
  if (raw) {
    try {
      const s = migrateSettings(JSON.parse(raw));
      if (validateSettings(s).length === 0) return { ...s, seed: randomSeed() };
    } catch {
      localStorage.removeItem(SAVED_KEY);
    }
  }
  const s = defaultSettings(randomSeed());
  s.players = [
    {
      name: t('setup.defaultName'),
      civId: 'random',
      leaderId: 'random',
      isHuman: true,
      difficulty: 'knight',
      personality: 'random',
    },
    makeBot(1),
    makeBot(2),
  ];
  return s;
}

export function NewGameScreen() {
  const [s, setS] = useState<GameSettings>(initialSettings);
  const [picking, setPicking] = useState(false);
  const update = (patch: Partial<GameSettings>) => setS({ ...s, ...patch });
  const bots = s.players.filter((p) => !p.isHuman);
  const human = s.players[0] as PlayerSetup;

  const setSize = (id: MapSizeId) => {
    if (id === 'custom') update({ mapSize: id });
    else update({ mapSize: id, width: MAP_SIZES[id].width, height: MAP_SIZES[id].height });
  };
  const setBotCount = (n: number) => {
    const count = Math.max(BOT_LIMITS.min, Math.min(BOT_LIMITS.max, n));
    const list = bots.slice(0, count);
    while (list.length < count) list.push(makeBot(list.length + 1));
    update({ players: [human, ...list] });
  };
  const setBot = (i: number, patch: Partial<PlayerSetup>) => {
    const list = bots.map((b, k) => (k === i ? { ...b, ...patch } : b));
    update({ players: [human, ...list] });
  };

  const errors = validateSettings(s);
  const maxPlayers = suggestedMaxPlayers(s.width, s.height);
  const crowded = s.players.length > maxPlayers;

  const start = async () => {
    localStorage.setItem(SAVED_KEY, JSON.stringify(s));
    if (await newGame(s)) screen.value = { id: 'game' };
  };

  const slider = (key: 'seaLevel' | 'forests' | 'mountains') => (
    <label class="field">
      <span>{t(`setup.${key}`)}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={s[key]}
        onInput={(e) =>
          update({ [key]: Number((e.target as HTMLInputElement).value) } as Partial<GameSettings>)
        }
      />
      <span class="num">{s[key]}</span>
    </label>
  );

  return (
    <div class="menu-screen">
      <div class="parchment menu-card setup">
        <h2 class="title">{t('setup.title')}</h2>
        <div class="setup-grid">
          <section>
            <h3>{t('setup.world')}</h3>
            <label class="field">
              <span>{t('setup.mapSize')}</span>
              <select
                value={s.mapSize}
                onChange={(e) => setSize((e.target as HTMLSelectElement).value as MapSizeId)}
              >
                {SIZE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {t(`mapSize.${id}`)}
                    {id !== 'custom' ? ` ${MAP_SIZES[id].width}×${MAP_SIZES[id].height}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {s.mapSize === 'custom' && (
              <label class="field">
                <span>{t('setup.customSize')}</span>
                <span>
                  <input
                    type="number"
                    min={CUSTOM_MAP_LIMITS.min}
                    max={CUSTOM_MAP_LIMITS.max}
                    value={s.width}
                    onInput={(e) => update({ width: Number((e.target as HTMLInputElement).value) })}
                  />
                  ×
                  <input
                    type="number"
                    min={CUSTOM_MAP_LIMITS.min}
                    max={CUSTOM_MAP_LIMITS.max}
                    value={s.height}
                    onInput={(e) => update({ height: Number((e.target as HTMLInputElement).value) })}
                  />
                </span>
              </label>
            )}
            <label class="field">
              <span>{t('setup.worldType')}</span>
              <select
                value={s.worldType}
                onChange={(e) => update({ worldType: (e.target as HTMLSelectElement).value as WorldType })}
              >
                {WORLD_TYPES.map((w) => (
                  <option key={w} value={w}>
                    {t(`worldType.${w}`)}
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
                  onInput={(e) => update({ seed: (e.target as HTMLInputElement).value })}
                />
                <button
                  class="btn small secondary"
                  title={t('setup.randomSeed')}
                  onClick={() => update({ seed: randomSeed() })}
                >
                  ⚄
                </button>
              </span>
            </label>
            {slider('seaLevel')}
            {slider('forests')}
            {slider('mountains')}
          </section>

          <section>
            <h3>{t('setup.rules')}</h3>
            <label class="field">
              <span>{t('setup.yourName')}</span>
              <input
                type="text"
                maxLength={24}
                value={human.name}
                onInput={(e) =>
                  update({ players: [{ ...human, name: (e.target as HTMLInputElement).value }, ...bots] })
                }
              />
            </label>
            <div class="field">
              <span>{t('setup.civ')}</span>
              <button class="btn small secondary civ-choice" onClick={() => setPicking(true)}>
                {(() => {
                  const civ = findCiv(human.civId);
                  const leader = findLeader(human.civId, human.leaderId);
                  return civ && leader ? (
                    <>
                      <Portrait civ={civ} leader={leader} size={28} />
                      {loc(leader.name, lang.value)} · {loc(civ.name, lang.value)}
                      <CivArms civ={civ} size={18} />
                    </>
                  ) : (
                    t('civ.random')
                  );
                })()}
              </button>
            </div>
            <label class="field">
              <span>{t('setup.fog')}</span>
              <input
                type="checkbox"
                checked={s.fogOfWar}
                onChange={(e) => update({ fogOfWar: (e.target as HTMLInputElement).checked })}
              />
            </label>
            <label class="field">
              <span>{t('setup.gameLength')}</span>
              <select
                value={s.gameLength}
                title={t('setup.gameLength.hint')}
                onChange={(e) => {
                  const gameLength = (e.target as HTMLSelectElement).value as GameLength;
                  // Правители вне диапазона эпох становятся «случайными»
                  const ok = new Set(picksFor(gameLength).map((p) => p.leader.id));
                  update({
                    gameLength,
                    players: s.players.map((p) =>
                      p.civId === 'random' || ok.has(p.leaderId)
                        ? p
                        : { ...p, civId: 'random', leaderId: 'random' },
                    ),
                  });
                }}
              >
                {GAME_LENGTH_IDS.map((id) => (
                  <option key={id} value={id}>
                    {loc(GAME_LENGTHS[id].name, lang.value)} ({ERA_ROMAN[GAME_LENGTHS[id].from]}–
                    {ERA_ROMAN[GAME_LENGTHS[id].to]})
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>{t('setup.turnLimit')}</span>
              <input
                type="number"
                min={0}
                max={2000}
                value={s.turnLimit}
                onInput={(e) => update({ turnLimit: Number((e.target as HTMLInputElement).value) })}
              />
            </label>
            <label class="field">
              <span>{t('setup.events')}</span>
              <select
                value={s.eventFrequency}
                onChange={(e) =>
                  update({ eventFrequency: (e.target as HTMLSelectElement).value as EventFrequency })
                }
              >
                {FREQS.map((f) => (
                  <option key={f} value={f}>
                    {t(`freq.${f}`)}
                  </option>
                ))}
              </select>
            </label>
            <div class="victories">
              <span>{t('setup.victories')}</span>
              {VICTORY_TYPES.map((v) => (
                <label key={v} class="check">
                  <input
                    type="checkbox"
                    checked={s.victories[v]}
                    onChange={(e) =>
                      update({ victories: { ...s.victories, [v]: (e.target as HTMLInputElement).checked } })
                    }
                  />
                  {t(`victory.${v}`)}
                </label>
              ))}
            </div>
          </section>

          <section class="bots">
            <h3>
              {t('setup.bots')}
              <input
                type="number"
                min={BOT_LIMITS.min}
                max={BOT_LIMITS.max}
                value={bots.length}
                onInput={(e) => setBotCount(Number((e.target as HTMLInputElement).value))}
              />
            </h3>
            <div class="bot-list">
              {bots.map((b, i) => (
                <div class="bot-row" key={i}>
                  <span class="bot-name">{b.name}</span>
                  <select
                    value={b.civId === 'random' ? 'random' : `${b.civId}:${b.leaderId}`}
                    title={t('setup.civ')}
                    onChange={(e) => {
                      const [civId = 'random', leaderId = 'random'] = (
                        e.target as HTMLSelectElement
                      ).value.split(':');
                      setBot(i, { civId, leaderId });
                    }}
                  >
                    <option value="random">{t('civ.random')}</option>
                    {picksFor(s.gameLength).map(({ civ, leader }) => (
                      <option key={leader.id} value={`${civ.id}:${leader.id}`}>
                        {loc(civ.name, lang.value)} — {loc(leader.name, lang.value)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={b.personality}
                    title={t('setup.personality')}
                    onChange={(e) =>
                      setBot(i, {
                        personality: (e.target as HTMLSelectElement).value as Personality | 'random',
                      })
                    }
                  >
                    <option value="random">{t('personality.random')}</option>
                    {PERSONALITIES.map((p) => (
                      <option key={p} value={p}>
                        {t(`personality.${p}`)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={b.difficulty}
                    title={t('setup.difficulty')}
                    onChange={(e) =>
                      setBot(i, { difficulty: (e.target as HTMLSelectElement).value as Difficulty })
                    }
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {t(`difficulty.${d}`)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        </div>

        {picking && (
          <CivPicker
            length={s.gameLength}
            disabled={new Set(bots.filter((b) => b.civId !== 'random').map((b) => b.civId))}
            onClose={() => setPicking(false)}
            onPick={(civId, leaderId) => {
              setPicking(false);
              update({ players: [{ ...human, civId, leaderId }, ...bots] });
            }}
          />
        )}
        {isHeavyGame(s) && <p class="warning">{t('setup.heavyWarning')}</p>}
        {crowded && <p class="warning">{t('setup.crowded', { max: maxPlayers })}</p>}
        {errors.map((e) => (
          <p class="error" key={e}>
            {t(e)}
          </p>
        ))}

        <div class="row">
          <button class="btn secondary" onClick={() => (screen.value = { id: 'menu' })}>
            {t('menu.back')}
          </button>
          <button class="btn" disabled={errors.length > 0 || busy.value} onClick={start}>
            {busy.value ? t('setup.generating') : t('setup.start')}
          </button>
        </div>
      </div>
    </div>
  );
}
