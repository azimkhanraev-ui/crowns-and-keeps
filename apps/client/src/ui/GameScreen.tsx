import { useEffect, useRef, useState } from 'preact/hooks';
import type { MatchSettings } from '@ck/shared';
import { t } from '../i18n';
import { screen } from './App';
import { Advisor } from './Advisor';
import { GameView, fps, loading } from '../game/view';

/** Экран партии: холст мира и интерфейс поверх него */
export function GameScreen({ settings }: { settings: MatchSettings }) {
  const host = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<GameView | null>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    loading.value = 'game.loadingMap';
    const v = new GameView(host.current!, settings);
    setView(v);
    return () => v.dispose();
  }, [settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setMenu((m) => !m);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class="game-screen">
      <canvas ref={host} class="world-canvas" />
      <TopBar />
      <BottomPanel view={view} />
      <div class="fps">{fps.value} FPS</div>
      {loading.value && (
        <div class="overlay">
          <div class="parchment loading-card">{t(loading.value)}</div>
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

function BottomPanel({ view }: { view: GameView | null }) {
  return (
    <div class="hud-bottom">
      <div class="hud-orders">
        {['move', 'attack', 'hold', 'stop', 'patrol', 'retreat'].map((o) => (
          <button key={o} class="order-btn" disabled title={t(`order.${o}`)}>
            <i class={`ord ord-${o}`} />
          </button>
        ))}
      </div>
      <div class="hud-selection">
        <span class="dim">{t('hud.nothingSelected')}</span>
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
