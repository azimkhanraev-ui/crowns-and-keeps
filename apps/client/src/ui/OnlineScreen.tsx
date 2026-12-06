import { useEffect, useState } from 'preact/hooks';
import {
  MAP_SIZES,
  ONLINE_LIMITS,
  ONLINE_MAP_SIZES,
  WORLD_TYPES,
  normalizeRoomCode,
  type RoomOptions,
} from '@ck/shared';
import { t } from '../i18n';
import { screen } from './App';
import { getServerUrl } from '../config';
import { netError, netRole } from '../game/online';
import {
  connect,
  createRoom,
  joinRoom,
  leaveOnline,
  netStatus,
  onlineGame,
  room,
  savedNick,
  startRoom,
} from '../game/online';

const OPTIONS_KEY = 'ck.roomOptions';
const DEFAULT_OPTIONS: RoomOptions = { mapSize: 'small', worldType: 'continents', bots: 1, fogOfWar: true };

function loadOptions(): RoomOptions {
  try {
    return {
      ...DEFAULT_OPTIONS,
      ...(JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') as Partial<RoomOptions>),
    };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

/** Сетевая игра: подключение, создание комнаты или вход по коду, лобби. */
export function OnlineScreen() {
  const [nick, setNick] = useState(savedNick());
  const [code, setCode] = useState('');
  const [opts, setOpts] = useState<RoomOptions>(loadOptions);
  const status = netStatus.value;
  const r = room.value;

  // Сервер начал партию — в игру
  useEffect(() => {
    if (onlineGame.value) screen.value = { id: 'game' };
  }, [onlineGame.value]);

  // Сразу проверяем, доступен ли сервер (и возвращаемся в комнату, если она была)
  useEffect(() => {
    if (netStatus.value === 'idle' || netStatus.value === 'failed') connect(savedNick());
  }, []);

  const update = (p: Partial<RoomOptions>) => {
    const next = { ...opts, ...p };
    setOpts(next);
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(next));
  };
  const back = () => {
    leaveOnline();
    screen.value = { id: 'menu' };
  };
  const busy = status === 'connecting' || status === 'reconnecting';

  if (r && !r.started) {
    const me = r.seats[r.you];
    const total = r.seats.length + r.options.bots;
    return (
      <div class="menu-screen">
        <div class="parchment menu-card online">
          <h2 class="title">{t('online.lobby')}</h2>
          <p class="dim">{t('online.codeHint')}</p>
          <p class="room-code" aria-label={t('online.code')}>
            {r.code}
          </p>
          <ul class="seats">
            {r.seats.map((s, i) => (
              <li key={i} class={s.online ? '' : 'dim'}>
                <span class={`dot ${s.online ? 'on' : ''}`} />
                {s.nick}
                {s.host && <small> · {t('online.host')}</small>}
                {i === r.you && <small> · {t('online.you')}</small>}
              </li>
            ))}
            {Array.from({ length: r.options.bots }, (_, i) => (
              <li key={`b${i}`} class="dim">
                <span class="dot bot" />
                {t('online.bot', { n: i + 1 })}
              </li>
            ))}
          </ul>
          <p class="dim">
            {t(`mapSize.${r.options.mapSize}`)} · {t(`worldType.${r.options.worldType}`)} ·{' '}
            {r.options.fogOfWar ? t('setup.fog') : t('online.noFog')}
          </p>
          {netRole.value === 'host' && <p class="notice">{t('online.hostNote')}</p>}
          {status === 'reconnecting' && <p class="error">{t('online.reconnecting')}</p>}
          <div class="row">
            {me?.host ? (
              <button class="btn" disabled={total < 2 || busy} onClick={startRoom}>
                {t('online.start')}
              </button>
            ) : (
              <p>{t('online.waitHost')}</p>
            )}
            <button class="btn secondary" onClick={back}>
              {t('online.leave')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="menu-screen">
      <div class="parchment menu-card online">
        <h2 class="title">{t('menu.online')}</h2>
        <p class="server-line">
          <span class={`dot ${status === 'online' ? 'on' : ''}`} />
          {getServerUrl() ? (
            <>
              {t('online.viaServer')}: <code>{getServerUrl()}</code>
            </>
          ) : (
            t('online.direct')
          )}{' '}
          <button class="link" onClick={() => (screen.value = { id: 'settings' })}>
            {t('online.change')}
          </button>
        </p>
        {status === 'connecting' && <p class="dim">{t('online.status.connecting')}…</p>}
        {status === 'failed' && (
          <div class="notice">
            <p>{t(netError.value ?? 'online.failed')}</p>
            <p class="dim">{t(getServerUrl() ? 'online.failedHelp' : 'online.failedHelpP2p')}</p>
          </div>
        )}
        <label class="field">
          <span>{t('online.nick')}</span>
          <input
            type="text"
            maxLength={ONLINE_LIMITS.nickMax}
            value={nick}
            placeholder={t('online.nickPlaceholder')}
            onInput={(e) => setNick((e.target as HTMLInputElement).value)}
          />
        </label>

        <section class="online-block">
          <h3>{t('online.join')}</h3>
          <div class="row">
            <input
              class="code-input"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              spellcheck={false}
              placeholder="ABCDE"
              value={code}
              onInput={(e) => setCode(normalizeRoomCode((e.target as HTMLInputElement).value))}
              onKeyDown={(e) =>
                e.key === 'Enter' && code.length === ONLINE_LIMITS.codeLength && joinRoom(nick, code)
              }
            />
            <button
              class="btn"
              disabled={code.length !== ONLINE_LIMITS.codeLength || busy}
              onClick={() => joinRoom(nick, code)}
            >
              {t('online.joinBtn')}
            </button>
          </div>
        </section>

        <section class="online-block">
          <h3>{t('online.create')}</h3>
          <label class="field">
            <span>{t('setup.mapSize')}</span>
            <select
              value={opts.mapSize}
              onChange={(e) =>
                update({ mapSize: (e.target as HTMLSelectElement).value as RoomOptions['mapSize'] })
              }
            >
              {ONLINE_MAP_SIZES.map((id) => (
                <option key={id} value={id}>
                  {t(`mapSize.${id}`)} {MAP_SIZES[id].width}×{MAP_SIZES[id].height}
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            <span>{t('setup.worldType')}</span>
            <select
              value={opts.worldType}
              onChange={(e) =>
                update({ worldType: (e.target as HTMLSelectElement).value as RoomOptions['worldType'] })
              }
            >
              {WORLD_TYPES.map((w) => (
                <option key={w} value={w}>
                  {t(`worldType.${w}`)}
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            <span>{t('setup.bots')}</span>
            <select
              value={String(opts.bots)}
              onChange={(e) => update({ bots: Number((e.target as HTMLSelectElement).value) })}
            >
              {Array.from({ length: ONLINE_LIMITS.maxBots + 1 }, (_, i) => (
                <option key={i} value={String(i)}>
                  {i}
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            <span>{t('setup.fog')}</span>
            <input
              type="checkbox"
              checked={opts.fogOfWar}
              onChange={(e) => update({ fogOfWar: (e.target as HTMLInputElement).checked })}
            />
          </label>
          <button class="btn" disabled={busy} onClick={() => createRoom(nick, opts)}>
            {t('online.createBtn')}
          </button>
        </section>

        <button class="btn secondary" onClick={back}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
