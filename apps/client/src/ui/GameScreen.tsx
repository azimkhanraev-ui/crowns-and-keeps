import { useEffect, useRef, useState } from 'preact/hooks';
import type { MatchSettings } from '@ck/shared';
import { t } from '../i18n';
import { screen } from './App';
import { Advisor } from './Advisor';
import { GameView, fps, gameOver, loading } from '../game/view';
import { pendingOrder, selection } from '../input/rtsInput';
import { viewMode } from '../game/kingMode';
import { AUTOPILOT, KingHud, autopilot } from './KingHud';

/** Экран партии: холст мира и интерфейс поверх него */
export function GameScreen({ settings }: { settings: MatchSettings }) {
  const host = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<GameView | null>(null);
  const [menu, setMenu] = useState(false);
  const [watching, setWatching] = useState(false);
  // Пауза: меню останавливает симуляцию
  useEffect(() => {
    view?.post({ t: 'pause', on: menu });
  }, [menu, view]);

  useEffect(() => {
    loading.value = 'game.loadingMap';
    const v = new GameView(host.current!, overlay.current!, settings);
    setView(v);
    return () => v.dispose();
  }, [settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !pendingOrder.value && !e.defaultPrevented) {
        // В режиме короля Esc сначала отпускает мышь и возвращает в RTS-вид
        if (viewMode.value === 'king') view?.toRts();
        setMenu((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  return (
    <div class="game-screen">
      <canvas ref={host} class="world-canvas" />
      <canvas ref={overlay} class="world-overlay" />
      <TopBar />
      {viewMode.value === 'king' ? <KingHud /> : <BottomPanel view={view} />}
      <div class="fps">{fps.value} FPS</div>
      {loading.value && (
        <div class="overlay">
          <div class="parchment loading-card">{t(loading.value)}</div>
        </div>
      )}
      {gameOver.value && !watching && (
        <div class="overlay">
          <div class={`parchment menu-card end-card ${gameOver.value.won ? 'won' : 'lost'}`}>
            <div class="end-crest">{gameOver.value.won ? '♔' : '⚑'}</div>
            <h2 class="title">{t(gameOver.value.won ? 'game.victory' : 'game.defeat')}</h2>
            <p>{t(gameOver.value.won ? 'game.victoryText' : 'game.defeatText')}</p>
            <nav class="menu-list">
              <button class="btn" onClick={() => (screen.value = { id: 'skirmish' })}>
                {t('game.again')}
              </button>
              <button class="btn secondary" onClick={() => setWatching(true)}>
                {t('game.watch')}
              </button>
              <button class="btn secondary" onClick={() => (screen.value = { id: 'menu' })}>
                {t('game.exit')}
              </button>
            </nav>
          </div>
        </div>
      )}
      {menu && (
        <div class="overlay">
          <div class="parchment menu-card">
            <h2 class="title">{t('game.paused')}</h2>
            <nav class="menu-list">
              <button class="btn" onClick={() => setMenu(false)}>
                {t('game.resume')}
              </button>
              <button class="btn secondary" onClick={() => (screen.value = { id: 'menu' })}>
                {t('game.exit')}
              </button>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}

function TopBar() {
  // Экономика появится на этапе M4; пока полоса ресурсов показывает нули
  const res = ['gold', 'wood', 'stone', 'iron', 'food'] as const;
  return (
    <div class="hud-top">
      {res.map((r) => (
        <span key={r} class="res" title={t(`res.${r}`)}>
          <i class={`res-icon res-${r}`} />
          {0}
        </span>
      ))}
    </div>
  );
}

const ORDERS = ['move', 'attack', 'hold', 'stop', 'patrol', 'retreat'] as const;
const TYPE_ICON: Record<string, string> = {
  spearman: '↟',
  swordsman: '⚔',
  archer: '➶',
  crossbowman: '⇶',
  knight: '♞',
  king: '♔',
};

function BottomPanel({ view }: { view: GameView | null }) {
  const sel = selection.value;
  const any = sel.length > 0;
  const order = (o: (typeof ORDERS)[number]) => {
    const input = view?.input;
    if (!input) return;
    const ids = input.selectedIds();
    if (!ids.length) return;
    if (o === 'attack' || o === 'patrol') pendingOrder.value = o;
    else if (o === 'hold') view.command({ type: 'hold', units: ids });
    else if (o === 'stop') view.command({ type: 'stop', units: ids });
    else if (o === 'retreat') view.command({ type: 'retreat', units: ids });
  };
  return (
    <div class="hud-bottom">
      <div class="hud-orders">
        {ORDERS.map((o) => (
          <button
            key={o}
            class={`order-btn${pendingOrder.value === o ? ' on' : ''}`}
            disabled={!any || o === 'move'}
            title={t(`order.${o}`) + (HOTKEY[o] ? ` (${HOTKEY[o]})` : '')}
            onClick={() => order(o)}
          >
            <i class={`ord ord-${o}`} />
          </button>
        ))}
        <button class="order-btn king-btn" title={t('king.toggle')} onClick={() => view?.toggleKing()}>
          <i class="ord ord-king" />
        </button>
        <button
          class="order-btn"
          title={t('king.autopilot') + ': ' + t(`autopilot.${autopilot.value}`)}
          onClick={() => {
            const next = AUTOPILOT[(AUTOPILOT.indexOf(autopilot.value) + 1) % AUTOPILOT.length]!;
            autopilot.value = next;
            view?.command({ type: 'kingAutopilot', mode: next });
          }}
        >
          <i class={`ord ord-ap-${autopilot.value}`} />
        </button>
      </div>
      <div class="hud-selection">
        {any ? (
          sel.map((c) => (
            <button
              key={c.type}
              class="unit-card"
              title={t(`unit.${c.type}`)}
              onClick={() => view?.input?.onlyType(c.type)}
            >
              <span class="unit-icon">{TYPE_ICON[c.type] ?? '•'}</span>
              <span class="unit-count">{c.count}</span>
              <span class="unit-hp" style={{ width: `${Math.round(c.hp * 100)}%` }} />
              <span class="unit-name">{t(`unit.${c.type}`)}</span>
            </button>
          ))
        ) : (
          <span class="dim">{t('hud.nothingSelected')}</span>
        )}
      </div>
      <div class="hud-right">
        <Minimap view={view} />
        <div class="advisor">
          <Advisor />
          <div class="advisor-stats">
            <span title={t('res.gold')}>
              <i class="res-icon res-gold" />0
            </span>
            <span title={t('res.population')}>
              <i class="res-icon res-pop" />
              0/0
            </span>
            <span title={t('res.mood')}>☺ 0</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const HOTKEY: Partial<Record<(typeof ORDERS)[number], string>> = {
  attack: 'G',
  hold: 'H',
  stop: 'X',
  patrol: 'P',
  retreat: 'Backspace',
};

function Minimap({ view }: { view: GameView | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!view) return;
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 100) return; // 10 раз в секунду достаточно
      last = now;
      const c = ref.current;
      if (!c || !view.minimap || !view.map) return;
      const g = c.getContext('2d')!;
      g.drawImage(view.minimap, 0, 0, c.width, c.height);
      const k = c.width / view.map.size;
      view.drawMinimapOverlay(g, k);
      const q = view.viewQuad();
      if (q.length === 4) {
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        g.lineWidth = 1.5;
        g.beginPath();
        q.forEach(([x, z], i) => (i ? g.lineTo(x * k, z * k) : g.moveTo(x * k, z * k)));
        g.closePath();
        g.stroke();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [view]);

  const jump = (e: MouseEvent) => {
    if (!view?.map || !view.rts || !(e.buttons & 1)) return;
    const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * view.map.size;
    const z = ((e.clientY - r.top) / r.height) * view.map.size;
    view.rts.moveTo(x, z);
  };
  return <canvas ref={ref} class="minimap" width={256} height={256} onMouseDown={jump} onMouseMove={jump} />;
}
