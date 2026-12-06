import { useEffect, useState } from 'preact/hooks';
import {
  MAP_SIZES,
  ONLINE_LIMITS,
  ONLINE_MAP_SIZES,
  WORLD_TYPES,
  normalizeRoomCode,
  CIVS_DATA_HASH,
  ERA_ROMAN,
  GAME_LENGTHS,
  GAME_LENGTH_IDS,
  MAX_BANS,
  PICK_MODES,
  PICK_SPREAD_WARN,
  findCiv,
  findLeader,
  loc,
  pickSpread,
  type CivChoice,
  type GameLength,
  type PickMode,
  type RoomInfo,
  type RoomOptions,
} from '@ck/shared';
import { lang, t } from '../i18n';
import { CivArms, CivPicker, Portrait } from './CivPicker';
import { sendBan, sendBeginner, sendPick } from '../game/online';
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
const DEFAULT_OPTIONS: RoomOptions = {
  mapSize: 'small',
  worldType: 'continents',
  bots: 1,
  fogOfWar: true,
  gameLength: 'world',
  pickMode: 'free',
  bans: 0,
  blind: false,
  duplicates: false,
};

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
  const [picker, setPicker] = useState<'pick' | 'ban' | null>(null);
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
                <SeatPick room={r} seat={i} />
                {me?.host ? (
                  <label class="check" title={t('online.beginnerHint')}>
                    <input
                      type="checkbox"
                      checked={s.beginner}
                      onChange={(e) => sendBeginner(i, (e.target as HTMLInputElement).checked)}
                    />
                    {t('online.beginner')}
                  </label>
                ) : (
                  s.beginner && <small title={t('online.beginnerHint')}> · {t('online.beginner')}</small>
                )}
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
            {r.options.fogOfWar ? t('setup.fog') : t('online.noFog')} ·{' '}
            {loc(GAME_LENGTHS[r.options.gameLength].name, lang.value)} · {t(`pickMode.${r.options.pickMode}`)}
            {r.options.blind ? ` · ${t('online.blind')}` : ''}
          </p>
          <PickPhase room={r} onOpen={setPicker} />
          {r.dataHash !== CIVS_DATA_HASH && <p class="warning">{t('online.dataMismatch')}</p>}
          {(() => {
            const chosen = r.picks.seats.map((x) => x.choice).filter((c): c is CivChoice => !!c);
            const n = pickSpread(chosen, r.options.gameLength);
            return n > PICK_SPREAD_WARN ? <p class="warning">{t('online.spreadWarn', { n })}</p> : null;
          })()}
          {picker && (
            <CivPicker
              length={r.options.gameLength}
              mode={picker}
              allowRandom={false}
              disabled={
                new Set([
                  ...r.picks.bans,
                  ...(picker === 'ban' || !r.options.duplicates
                    ? r.picks.seats.map((x) => x.choice?.civId ?? '')
                    : []),
                ])
              }
              onClose={() => setPicker(null)}
              onPick={(civId, leaderId) => {
                setPicker(null);
                if (picker === 'ban') sendBan(civId);
                else sendPick(civId, leaderId);
              }}
            />
          )}
          {netRole.value === 'host' && <p class="notice">{t('online.hostNote')}</p>}
          {status === 'reconnecting' && <p class="error">{t('online.reconnecting')}</p>}
          <div class="row">
            {me?.host ? (
              <button
                class="btn"
                disabled={
                  total < 2 ||
                  busy ||
                  (r.picks.phase !== 'done' &&
                    (r.options.pickMode === 'free' || r.options.pickMode === 'draft'))
                }
                onClick={startRoom}
              >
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
          <label class="field">
            <span>{t('setup.gameLength')}</span>
            <select
              value={opts.gameLength}
              onChange={(e) => update({ gameLength: (e.target as HTMLSelectElement).value as GameLength })}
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
            <span>{t('online.pickMode')}</span>
            <select
              value={opts.pickMode}
              onChange={(e) => update({ pickMode: (e.target as HTMLSelectElement).value as PickMode })}
            >
              {PICK_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`pickMode.${m}`)}
                </option>
              ))}
            </select>
          </label>
          {(opts.pickMode === 'free' || opts.pickMode === 'draft') && (
            <>
              <label class="field">
                <span>{t('online.bans')}</span>
                <select
                  value={String(opts.bans)}
                  onChange={(e) => update({ bans: Number((e.target as HTMLSelectElement).value) })}
                >
                  {Array.from({ length: MAX_BANS + 1 }, (_, i) => (
                    <option key={i} value={String(i)}>
                      {i}
                    </option>
                  ))}
                </select>
              </label>
              <label class="field">
                <span>{t('online.blind')}</span>
                <input
                  type="checkbox"
                  checked={opts.blind}
                  onChange={(e) => update({ blind: (e.target as HTMLInputElement).checked })}
                />
              </label>
              <label class="field">
                <span>{t('online.duplicates')}</span>
                <input
                  type="checkbox"
                  checked={opts.duplicates}
                  onChange={(e) => update({ duplicates: (e.target as HTMLInputElement).checked })}
                />
              </label>
            </>
          )}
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

/** Выбор места в лобби: портрет и имя, «скрыто» при слепом выборе или «ещё выбирает». */
function SeatPick({ room, seat }: { room: RoomInfo; seat: number }) {
  const p = room.picks.seats[seat];
  if (!p || room.picks.phase === 'ban') return null;
  const civ = p.choice ? findCiv(p.choice.civId) : undefined;
  const leader = p.choice ? findLeader(p.choice.civId, p.choice.leaderId) : undefined;
  if (civ && leader)
    return (
      <span class="civ-choice">
        {' '}
        · <Portrait civ={civ} leader={leader} size={22} /> {loc(leader.name, lang.value)} (
        {loc(civ.name, lang.value)})
      </span>
    );
  return <small class="dim"> · {t(p.locked ? 'online.hidden' : 'online.notPicked')}</small>;
}

/** Строка фазы выбора и кнопка «выбрать / запретить», когда очередь ваша. */
function PickPhase({ room, onOpen }: { room: RoomInfo; onOpen(mode: 'pick' | 'ban'): void }) {
  const ph = room.picks;
  const free = room.options.pickMode === 'free' || room.options.pickMode === 'draft';
  if (!free) return null;
  const nick = room.seats[ph.turn]?.nick ?? '';
  const myTurn = ph.turn === room.you || (ph.turn === -1 && !ph.seats[room.you]?.locked);
  const line =
    ph.phase === 'ban'
      ? t('online.phase.ban', { nick })
      : ph.phase === 'done'
        ? t('online.phase.done')
        : ph.turn >= 0
          ? t('online.phase.pickTurn', { nick })
          : t('online.phase.pick');
  return (
    <div class="notice">
      <p>{line}</p>
      {ph.bans.length > 0 && (
        <p class="dim">
          {t('online.banned', {
            list: ph.bans
              .map((id) => {
                const c = findCiv(id);
                return c ? loc(c.name, lang.value) : id;
              })
              .join(', '),
          })}
          {ph.bans.map((id) => {
            const c = findCiv(id);
            return c ? <CivArms key={id} civ={c} size={16} /> : null;
          })}
        </p>
      )}
      {ph.phase !== 'done' && myTurn && (
        <button class="btn small" onClick={() => onOpen(ph.phase === 'ban' ? 'ban' : 'pick')}>
          {t(ph.phase === 'ban' ? 'online.yourBan' : 'online.yourPick')}
        </button>
      )}
    </div>
  );
}
