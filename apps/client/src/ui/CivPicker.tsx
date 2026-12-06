import { useMemo, useState } from 'preact/hooks';
import {
  ARCHETYPES,
  ERA_ROMAN,
  GAME_LENGTHS,
  RADAR_AXES,
  armsToSvg,
  describeEffects,
  loc,
  picksFor,
  pickReport,
  pickUnit,
  pickBuilding,
  portraitSvg,
  profileOf,
  type Archetype,
  type CivDef,
  type GameLength,
  type Leader,
  type PeakProfile,
} from '@ck/shared';
import { lang, t } from '../i18n';

let uid = 0;

function Svg({ html, class: cls }: { html: string; class?: string }) {
  return <span class={cls} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Portrait({ civ, leader, size = 56 }: { civ: CivDef; leader: Leader; size?: number }) {
  const html = useMemo(
    () => portraitSvg({ civId: civ.id, leaderId: leader.id, color: civ.color, uid: `p${uid++}` }),
    [civ.id, leader.id],
  );
  return (
    <span class="portrait" style={{ width: `${size}px`, height: `${size}px` }}>
      <Svg html={html} />
    </span>
  );
}

export function CivArms({ civ, size = 32 }: { civ: CivDef; size?: number }) {
  const html = useMemo(() => armsToSvg(civ.arms, `a${uid++}`, loc(civ.name, lang.value)), [civ.id]);
  return (
    <span
      class="crest"
      style={{ width: `${size}px`, height: `${size * 1.1}px` }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** Радар силы по шести осям (доля очков бюджета) */
function Radar({ values }: { values: Record<string, number> }) {
  const max = Math.max(1, ...Object.values(values));
  const R = 60;
  const pt = (i: number, r: number) => {
    const a = (Math.PI * 2 * i) / RADAR_AXES.length - Math.PI / 2;
    return [100 + Math.cos(a) * r, 80 + Math.sin(a) * r] as const;
  };
  const poly = RADAR_AXES.map((ax, i) => pt(i, (R * Math.max(0, values[ax] ?? 0)) / max).join(',')).join(' ');
  return (
    <svg class="radar" viewBox="0 0 200 160" role="img" aria-label={t('picker.radar')}>
      {[1, 0.66, 0.33].map((k) => (
        <polygon
          key={k}
          points={RADAR_AXES.map((_, i) => pt(i, R * k).join(',')).join(' ')}
          fill="none"
          stroke="#b49a6a"
          stroke-width="0.8"
        />
      ))}
      <polygon points={poly} fill="rgba(168,32,26,0.35)" stroke="#a8201a" stroke-width="1.5" />
      {RADAR_AXES.map((ax, i) => {
        const [x, y] = pt(i, R + 14);
        return (
          <text
            key={ax}
            x={x}
            y={y}
            text-anchor="middle"
            dominant-baseline="middle"
            font-size="10"
            fill="#2a1d10"
          >
            {t(`radar.${ax}`)}
          </text>
        );
      })}
    </svg>
  );
}

/** Сила по эпохам — столбики; эпохи вне партии бледнее */
function Curve({ curve, length }: { curve: number[]; length: GameLength }) {
  const max = Math.max(...curve);
  const g = GAME_LENGTHS[length];
  return (
    <div class="curve" aria-label={t('picker.curve')}>
      {curve.map((v, i) => (
        <span
          key={i}
          class={`bar ${i + 1 < g.from || i + 1 > g.to ? 'out' : ''}`}
          title={`${ERA_ROMAN[(i + 1) as 1]}: ${v.toFixed(1)}`}
        >
          <span style={{ height: `${(v / max) * 100}%` }} />
          <small>{ERA_ROMAN[(i + 1) as 1]}</small>
        </span>
      ))}
    </div>
  );
}

export interface PickerProps {
  length: GameLength;
  /** Державы, которые нельзя выбрать (заняты или запрещены) */
  disabled?: ReadonlySet<string>;
  /** ban — выбирается держава целиком для запрета */
  mode?: 'pick' | 'ban';
  allowRandom?: boolean;
  onPick(civId: string, leaderId: string): void;
  onClose(): void;
}

/** Экран выбора державы и правителя: фильтры, карточки, подробности с радаром. */
export function CivPicker({
  length,
  disabled,
  mode = 'pick',
  allowRandom = true,
  onPick,
  onClose,
}: PickerProps) {
  const all = picksFor(length);
  const [arch, setArch] = useState<Archetype | ''>('');
  const [prof, setProf] = useState<PeakProfile | ''>('');
  const [diff, setDiff] = useState(0);
  const [q, setQ] = useState('');
  const first = all.find(({ civ }) => !disabled?.has(civ.id)) ?? all[0];
  const [sel, setSel] = useState(first ? `${first.civ.id}:${first.leader.id}` : '');
  const L = lang.value;
  const list = all.filter(
    ({ civ, leader }) =>
      (!arch || leader.archetypes.includes(arch)) &&
      (!prof || profileOf(leader.peak) === prof) &&
      (!diff || leader.difficulty === diff) &&
      (!q || `${loc(civ.name, L)} ${loc(leader.name, L)}`.toLowerCase().includes(q.toLowerCase())),
  );
  const cur = all.find(({ civ, leader }) => `${civ.id}:${leader.id}` === sel) ?? list[0];
  const report = cur ? pickReport(cur) : null;
  const blocked = (civId: string) => disabled?.has(civId) ?? false;

  return (
    <div class="overlay" role="dialog" aria-modal="true" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div class="parchment picker">
        <h2 class="title">{t(mode === 'ban' ? 'picker.banTitle' : 'picker.title')}</h2>
        <div class="row filters">
          <input
            type="search"
            placeholder={t('picker.search')}
            value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          />
          <select
            value={arch}
            onChange={(e) => setArch((e.target as HTMLSelectElement).value as Archetype | '')}
          >
            <option value="">{t('picker.anyArchetype')}</option>
            {ARCHETYPES.map((a) => (
              <option key={a} value={a}>
                {t(`archetype.${a}`)}
              </option>
            ))}
          </select>
          <select
            value={prof}
            onChange={(e) => setProf((e.target as HTMLSelectElement).value as PeakProfile | '')}
          >
            <option value="">{t('picker.anyPeak')}</option>
            {(['early', 'mid', 'late'] as const).map((p) => (
              <option key={p} value={p}>
                {t(`profile.${p}`)}
              </option>
            ))}
          </select>
          <select
            value={String(diff)}
            onChange={(e) => setDiff(Number((e.target as HTMLSelectElement).value))}
          >
            <option value="0">{t('picker.anyDifficulty')}</option>
            {[1, 2, 3].map((d) => (
              <option key={d} value={String(d)}>
                {t(`picker.diff${d}`)}
              </option>
            ))}
          </select>
        </div>
        <div class="picker-body">
          <ul class="picker-list">
            {list.map(({ civ, leader }) => {
              const id = `${civ.id}:${leader.id}`;
              return (
                <li key={id}>
                  <button
                    class={`pick-card ${id === sel ? 'active' : ''}`}
                    disabled={blocked(civ.id)}
                    onClick={() => setSel(id)}
                    onDblClick={() => !blocked(civ.id) && onPick(civ.id, leader.id)}
                  >
                    <Portrait civ={civ} leader={leader} size={44} />
                    <span>
                      <b>{loc(leader.name, L)}</b>
                      <small>
                        {loc(civ.name, L)} · {t(`profile.${profileOf(leader.peak)}`)}
                      </small>
                    </span>
                    <CivArms civ={civ} size={24} />
                  </button>
                </li>
              );
            })}
            {list.length === 0 && <li class="dim">{t('picker.none')}</li>}
          </ul>
          {cur && report && (
            <div class="picker-detail">
              <div class="row">
                <Portrait civ={cur.civ} leader={cur.leader} size={84} />
                <div>
                  <h3>
                    {loc(cur.leader.name, L)} <CivArms civ={cur.civ} size={28} />
                  </h3>
                  <p class="dim">
                    {loc(cur.leader.title, L)}, {loc(cur.leader.years, L)}
                  </p>
                  <p>
                    {cur.leader.archetypes.map((a) => t(`archetype.${a}`)).join(', ')} · {t('picker.peak')}{' '}
                    {ERA_ROMAN[cur.leader.peak[0]]}
                    {cur.leader.peak[1] !== cur.leader.peak[0]
                      ? `–${ERA_ROMAN[cur.leader.peak[1]]}`
                      : ''} · {t(`picker.diff${cur.leader.difficulty}`)}
                  </p>
                </div>
              </div>
              <div class="row">
                <Radar values={report.radar} />
                <Curve curve={report.curve} length={length} />
              </div>
              <dl>
                <dt>{t('picker.bonuses')}</dt>
                {[...cur.civ.bonuses, cur.leader.bonus].map((b) => (
                  <dd key={b.id}>
                    <b>{loc(b.name, L)}.</b> {describeEffects(b.effects, L)}
                  </dd>
                ))}
                <dt>{t('picker.penalty')}</dt>
                {[cur.civ.penalty, ...(cur.leader.penalty ? [cur.leader.penalty] : [])].map((b) => (
                  <dd key={b.id}>
                    <b>{loc(b.name, L)}.</b> {describeEffects(b.effects, L)}
                  </dd>
                ))}
                <dt>{t('picker.unit')}</dt>
                <dd>
                  <b>{loc(pickUnit(cur).name, L)}.</b> {loc(pickUnit(cur).text, L)}
                </dd>
                <dt>{t('picker.building')}</dt>
                <dd>
                  <b>{loc(pickBuilding(cur).name, L)}.</b> {loc(pickBuilding(cur).text, L)}
                </dd>
                <dt>{t('picker.edict')}</dt>
                <dd>
                  <b>{loc(cur.leader.edict.name, L)}.</b> {loc(cur.leader.edict.text, L)}{' '}
                  <small class="dim">{t('picker.cooldown', { n: cur.leader.edict.cooldown })}</small>
                </dd>
                <dt>{t('picker.goodAgainst')}</dt>
                <dd>{loc(cur.leader.goodAgainst, L)}</dd>
                <dt>{t('picker.weakAgainst')}</dt>
                <dd>{loc(cur.leader.weakAgainst, L)}</dd>
              </dl>
              {cur.leader.lines && <p class="quote">«{loc(cur.leader.lines.greeting, L)}»</p>}
              <details>
                <summary>{t('picker.history')}</summary>
                <p>{loc(cur.civ.history, L)}</p>
                <p>{loc(cur.leader.history, L)}</p>
              </details>
            </div>
          )}
        </div>
        <div class="row">
          <button class="btn secondary" onClick={onClose}>
            {t('menu.back')}
          </button>
          {allowRandom && mode === 'pick' && (
            <button class="btn secondary" onClick={() => onPick('random', 'random')}>
              {t('civ.random')}
            </button>
          )}
          <button
            class="btn"
            disabled={!cur || blocked(cur.civ.id)}
            onClick={() => cur && onPick(cur.civ.id, cur.leader.id)}
          >
            {t(mode === 'ban' ? 'picker.ban' : 'picker.choose')}
          </button>
        </div>
      </div>
    </div>
  );
}
