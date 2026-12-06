import { CivArms } from './CivPicker';
import { describeEffects, findCiv, findEvent } from '@ck/shared';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  FEATURES,
  NO_RESOURCE,
  RELIEFS,
  RESOURCES,
  TERRAINS,
  UNITS,
  UNKNOWN,
  YIELD_KEYS,
  decodeBits,
  findPath,
  isLandPassable,
  landMoveCost,
  seasonOf,
  tileDefense,
  tileYields,
  yearOf,
  loc,
  type PlayerView,
  type Unit,
} from '@ck/shared';
import { lang, t } from '../i18n';
import { screen } from './App';
import { Crest } from './Crest';
import { MapRenderer } from '../render/MapRenderer';
import { Minimap } from '../render/minimap';
import {
  busy,
  canUndo,
  endTurn,
  exportSave,
  lastEvents,
  leaveGame,
  saveToSlot,
  sendCommand,
  undo,
  view,
} from '../game/store';
import { netRole, onlineGame, room } from '../game/online';

/** Путь для предпросмотра (по знаниям игрока) и сколько шагов доступно в этот ход. */
function previewPath(v: PlayerView, unit: Unit, to: number): { path: number[] | null; reachable: number } {
  const n = v.map.width * v.map.height;
  const explored = decodeBits(v.explored, n);
  const foreign = new Set(v.units.filter((u) => u.owner !== v.me).map((u) => u.tile));
  const path = findPath(v.map, unit.tile, to, (i) => {
    if (!explored[i] || v.map.terrain[i] === UNKNOWN) return 1;
    if (!isLandPassable(v.map, i) || foreign.has(i)) return -1;
    return landMoveCost(v.map, i);
  });
  if (!path) return { path: null, reachable: 0 };
  let moves = unit.moves;
  let reachable = 0;
  for (const step of path) {
    if (moves <= 0) break;
    moves -= explored[step] ? landMoveCost(v.map, step) : 1;
    reachable++;
  }
  return { path, reachable };
}

function TileTooltip({ v, tile, x, y }: { v: PlayerView; tile: number; x: number; y: number }) {
  const n = v.map.width * v.map.height;
  const explored = decodeBits(v.explored, n);
  const tx = tile % v.map.width;
  const ty = (tile - tx) / v.map.width;
  const terrain = v.map.terrain[tile] as number;
  const style = { left: `${x + 18}px`, top: `${y + 18}px` };
  if (!explored[tile] || terrain === UNKNOWN) {
    return (
      <div class="tooltip parchment" style={style}>
        <b>{t('tile.unknown')}</b>
        <div class="dim">
          ({tx}, {ty})
        </div>
      </div>
    );
  }
  const relief = v.map.relief[tile] as number;
  const feature = v.map.feature[tile] as number;
  const res = v.map.resource[tile] as number;
  const y0 = tileYields(v.map, tile);
  const units = v.units.filter((u) => u.tile === tile);
  const def = tileDefense(v.map, tile);
  return (
    <div class="tooltip parchment" style={style}>
      <b>
        {t(`terrain.${TERRAINS[terrain]?.id}`)}
        {relief !== 0 && `, ${t(`relief.${RELIEFS[relief]?.id}`)}`}
        {feature !== 0 && `, ${t(`feature.${FEATURES[feature]?.id}`)}`}
      </b>
      {res !== NO_RESOURCE && (
        <div>
          {t('tile.resource')}: {t(`resource.${RESOURCES[res]?.id}`)} (
          {t(`resourceKind.${RESOURCES[res]?.kind}`)})
        </div>
      )}
      {v.map.river[tile] !== 0 && <div>{t('tile.river')}</div>}
      <div class="yields">
        {YIELD_KEYS.filter((k) => y0[k] > 0).map((k) => (
          <span key={k} class={`yi yi-${k}`} title={t(`yield.${k}`)}>
            {y0[k]}
          </span>
        ))}
      </div>
      {!TERRAINS[terrain]?.water && (
        <div class="dim">
          {RELIEFS[relief]?.passable
            ? t('tile.moveCost', { cost: landMoveCost(v.map, tile) })
            : t('tile.impassable')}
          {def !== 0 && ` · ${t('tile.defense', { def: def > 0 ? `+${def}` : def })}`}
        </div>
      )}
      {units.map((u) => (
        <div key={u.id}>
          <span
            class="swatch"
            style={{ background: `#${(v.players[u.owner]?.color ?? 0).toString(16).padStart(6, '0')}` }}
          />
          {UNITS[u.type] ? loc(UNITS[u.type]!.name, lang.value) : u.type} — {v.players[u.owner]?.name}
        </div>
      ))}
      <div class="dim">
        ({tx}, {ty})
      </div>
    </div>
  );
}

function UnitPanel({ unit, v }: { unit: Unit; v: PlayerView }) {
  const def = UNITS[unit.type];
  return (
    <div class="unit-panel parchment">
      <b>{def ? loc(def.name, lang.value) : unit.type}</b>
      <div>
        {t('unit.moves')}: {unit.moves}/{def?.moves ?? 0}
      </div>
      <div>
        {t('unit.hp')}: {unit.hp}
      </div>
      {def && def.strength > 0 && (
        <div>
          {t('unit.strength')}: {def.strength}
        </div>
      )}
      <div class="dim">{unit.owner === v.me ? t('unit.hintMove') : v.players[unit.owner]?.name}</div>
    </div>
  );
}

const formatYear = (y: number) => (y < 0 ? t('year.bc', { year: -y }) : String(y));

export function GameScreen() {
  const host = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const minimapRef = useRef<Minimap | null>(null);
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState<{ tile: number; x: number; y: number }>({ tile: -1, x: 0, y: 0 });
  const [selected, setSelected] = useState<number | null>(null);
  const mouse = useRef({ x: 0, y: 0 });
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selected;

  const v = view.value;
  const selUnit = v && selected !== null ? (v.units.find((u) => u.id === selected) ?? null) : null;

  // --- инициализация рендерера
  useEffect(() => {
    if (!host.current) return;
    let disposed = false;
    const r = new MapRenderer({
      onHover: (tile) => setHover({ tile, x: mouse.current.x, y: mouse.current.y }),
      onClick: (tile, button) => onTileClick(tile, button),
      onCamera: () => minimapRef.current?.drawViewport(r.viewport()),
    });
    rendererRef.current = r;
    void r.init(host.current).then(() => {
      if (disposed) {
        r.destroy();
        return;
      }
      setReady(true);
    });
    return () => {
      disposed = true;
      rendererRef.current = null;
      r.destroy();
    };
  }, []);

  // --- обновление вида
  useEffect(() => {
    const r = rendererRef.current;
    if (!ready || !r || !v) return;
    r.setView(v, lastEvents.value);
    if (miniRef.current) {
      if (!minimapRef.current) minimapRef.current = new Minimap(miniRef.current);
      const mm = minimapRef.current;
      mm.layout(v, 220, 180);
      mm.drawBase(v);
      mm.drawViewport(r.viewport());
    }
    if (selected !== null && !v.units.some((u) => u.id === selected && u.owner === v.me)) setSelected(null);
  }, [ready, v]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!ready || !r) return;
    r.setSelection(selUnit);
    if (selUnit && v && hover.tile >= 0 && hover.tile !== selUnit.tile && selUnit.owner === v.me) {
      const { path, reachable } = previewPath(v, selUnit, hover.tile);
      r.setPath(path, reachable);
    } else r.setPath(null, 0);
  }, [ready, selUnit, hover.tile, v]);

  useEffect(() => {
    rendererRef.current?.setHover(hover.tile);
  }, [hover.tile, ready]);

  function onTileClick(tile: number, button: number): void {
    const cur = view.value;
    if (!cur) return;
    const sel = selectedRef.current;
    const mine = cur.units.filter((u) => u.tile === tile && u.owner === cur.me);
    if (button === 0 && mine.length > 0) {
      // повторный клик по тайлу перебирает юниты на нём
      const idx = mine.findIndex((u) => u.id === sel);
      setSelected((mine[(idx + 1) % mine.length] as Unit).id);
      return;
    }
    if (sel !== null) {
      void sendCommand({ type: 'moveUnit', unitId: sel, to: tile });
      return;
    }
    setSelected(null);
  }

  function nextUnit(): void {
    const cur = view.value;
    if (!cur) return;
    const ready = cur.units.filter((u) => u.owner === cur.me && u.moves > 0);
    if (ready.length === 0) return;
    const idx = ready.findIndex((u) => u.id === selectedRef.current);
    const u = ready[(idx + 1) % ready.length] as Unit;
    setSelected(u.id);
    rendererRef.current?.centerOn(u.tile);
  }

  // --- клавиатура
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const r = rendererRef.current;
      const step = 60;
      if (e.key === 'Enter') void endTurn();
      else if (e.key === 'Escape') setSelected(null);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void undo();
      } else if (e.key === ' ' || e.key.toLowerCase() === 'n') {
        e.preventDefault();
        nextUnit();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') r?.panBy(step, 0);
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') r?.panBy(-step, 0);
      else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') r?.panBy(0, step);
      else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') r?.panBy(0, -step);
      else if (e.key === '+' || e.key === '=') r?.zoomAt(1.2);
      else if (e.key === '-') r?.zoomAt(1 / 1.2);
      else if (e.key === 'F5') {
        e.preventDefault();
        void saveToSlot();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onMiniPointer = (e: PointerEvent) => {
    if (e.type === 'pointermove' && e.buttons === 0) return;
    const c = miniRef.current;
    const mm = minimapRef.current;
    const r = rendererRef.current;
    if (!c || !mm || !r) return;
    const rect = c.getBoundingClientRect();
    const p = mm.toWorld(
      ((e.clientX - rect.left) / rect.width) * c.width,
      ((e.clientY - rect.top) / rect.height) * c.height,
    );
    r.centerOnWorld(p.x, p.y);
  };

  const me = v?.players[v.me];
  return (
    <div class="game-screen" onPointerMove={(e) => (mouse.current = { x: e.clientX, y: e.clientY })}>
      <div class="map-host" ref={host} />
      {v && me && (
        <>
          <header class="topbar parchment">
            {findCiv(me.civId) ? (
              <CivArms civ={findCiv(me.civId)!} size={30} />
            ) : (
              <Crest seed={`player:${me.id}:${me.name}`} size={30} />
            )}
            <b>{me.name}</b>
            <span class="sep" />
            <span>
              {t(`season.${seasonOf(v.turn)}`)} {formatYear(yearOf(v.turn, v.settings.gameLength))}
            </span>
            <span class="dim">{t('hud.turn', { n: v.turn + 1 })}</span>
            <span class="grow" />
            {onlineGame.value ? (
              <span class="dim" title={t('online.code')}>
                {t('online.roomLabel', { code: room.value?.code ?? '' })} ·{' '}
                {t('online.ready', {
                  n: v.players.filter((p) => p.isHuman && p.alive && p.endedTurn).length,
                  total: v.players.filter((p) => p.isHuman && p.alive).length,
                })}
              </span>
            ) : (
              <>
                <button
                  class="btn small secondary"
                  disabled={!canUndo.value || busy.value}
                  onClick={() => void undo()}
                  title="Ctrl+Z"
                >
                  {t('hud.undo')}
                </button>
                <button class="btn small secondary" onClick={() => void saveToSlot()} title="F5">
                  {t('hud.save')}
                </button>
                <button class="btn small secondary" onClick={() => void exportSave()}>
                  {t('hud.export')}
                </button>
              </>
            )}
            <button
              class="btn small secondary"
              onClick={() => {
                if (onlineGame.value && netRole.value === 'host' && !confirm(t('online.hostLeaveConfirm')))
                  return;
                leaveGame();
                screen.value = { id: 'menu' };
              }}
            >
              {t('hud.menu')}
            </button>
          </header>
          {selUnit && <UnitPanel unit={selUnit} v={v} />}
          {v.pendingEvent && <EventDialog v={v} />}
          <div class="minimap parchment">
            <canvas ref={miniRef} onPointerDown={onMiniPointer} onPointerMove={onMiniPointer} />
          </div>
          <button class="btn end-turn" disabled={busy.value} onClick={() => void endTurn()} title="Enter">
            {busy.value
              ? t('hud.thinking')
              : onlineGame.value && me.endedTurn
                ? t('online.waiting')
                : t('hud.endTurn')}
          </button>
          {hover.tile >= 0 && <TileTooltip v={v} tile={hover.tile} x={hover.x} y={hover.y} />}
        </>
      )}
    </div>
  );
}

/** Событие державы: выбор одного из равноценных вариантов */
function EventDialog({ v }: { v: PlayerView }) {
  const me = v.players[v.me];
  const civ = me ? findCiv(me.civId) : undefined;
  const ev = me && v.pendingEvent ? findEvent(me.civId, v.pendingEvent) : undefined;
  if (!civ || !ev) return null;
  const L = lang.value;
  return (
    <div class="overlay" role="dialog" aria-modal="true">
      <div class="parchment event-dialog">
        <h2 class="title">
          <CivArms civ={civ} size={28} /> {loc(ev.title, L)}
        </h2>
        <p>{loc(ev.text, L)}</p>
        <div class="event-options">
          {ev.options.map((o, i) => (
            <button
              key={i}
              class="btn secondary"
              disabled={busy.value}
              onClick={() => void sendCommand({ type: 'chooseEvent', option: i })}
            >
              <b>{loc(o.text, L)}</b>
              <small>
                {describeEffects(o.effects, L).replace(/\.$/, '')} —{' '}
                {o.turns > 0 ? t('civEvent.turns', { n: o.turns }) : t('civEvent.now')}
              </small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
