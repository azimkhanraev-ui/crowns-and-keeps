import { signal } from '@preact/signals';
import { t } from '../i18n';
import { heroHud } from '../game/view';
import { RADIAL, RADIAL_DISABLED, radial } from '../game/kingMode';
import { controls, keyLabel } from '../game/controls';

export const AUTOPILOT = ['army', 'lead', 'keep'] as const;
export type Autopilot = (typeof AUTOPILOT)[number];
export const autopilot = signal<Autopilot>('army');

/** Интерфейс режима короля: здоровье, выносливость, бойцы рядом, прицел и подсказки */
export function KingHud() {
  const h = heroHud.value;
  if (!h) return null;
  const k = controls.value.keys;
  const hp = Math.max(0, h.hp / h.maxHp);
  return (
    <>
      <div class="crosshair" />
      <div class="king-hud">
        <div class="king-bars">
          <div class="bar hp" title={t('king.health')}>
            <span style={{ width: `${hp * 100}%` }} />
            <b>
              {Math.ceil(h.hp)} / {h.maxHp}
            </b>
          </div>
          <div class="bar stamina" title={t('king.stamina')}>
            <span style={{ width: `${h.stamina}%` }} />
          </div>
        </div>
        <div class={`king-near${h.near ? ' on' : ''}`}>
          {t('king.near', { n: h.near })}
          {h.near > 0 && <span class="aura">{t(h.rally > 0 ? 'king.auraRally' : 'king.aura')}</span>}
        </div>
        <div class="king-status">
          {h.mounted && <span class="chip">♞ {t('king.mounted')}</span>}
          {h.rally > 0 ? (
            <span class="chip gold">📯 {t('king.rallyOn', { s: Math.ceil(h.rally) })}</span>
          ) : h.rallyCd > 0 ? (
            <span class="chip dim">📯 {Math.ceil(h.rallyCd)} с</span>
          ) : (
            <span class="chip">📯 {t('king.rallyReady')}</span>
          )}
          {h.nearKeep && h.restCd <= 0 && (
            <span class="chip">♜ {t('king.restReady', { key: keyLabel(k.interact) })}</span>
          )}
        </div>
        {h.wounded > 0 && <div class="king-wounded">{t('king.wounded', { s: Math.ceil(h.wounded) })}</div>}
      </div>
      <div class="king-hints">
        <span>
          <kbd>
            {keyLabel(k.forward)}
            {keyLabel(k.left)}
            {keyLabel(k.back)}
            {keyLabel(k.right)}
          </kbd>{' '}
          {t('king.hint.move')}
        </span>
        <span>
          <kbd>{keyLabel(k.sprint)}</kbd> {t('king.hint.sprint')}
        </span>
        <span>
          <kbd>{keyLabel(k.dodge)}</kbd> {t('king.hint.dodge')}
        </span>
        <span>
          <kbd>ЛКМ</kbd> {t('king.hint.attack')}
        </span>
        <span>
          <kbd>ПКМ</kbd> {t('king.hint.block')}
        </span>
        <span>
          <kbd>{keyLabel(k.mount)}</kbd> {t('king.hint.mount')}
        </span>
        <span>
          <kbd>{keyLabel(k.edict)}</kbd> {t('king.hint.edict')}
        </span>
        <span>
          <kbd>{keyLabel(k.interact)}</kbd> {t('king.hint.rest')}
        </span>
        <span>
          <kbd>{keyLabel(k.radial)}</kbd> {t('king.hint.radial')}
        </span>
        <span>
          <kbd>{keyLabel(k.lockOn)}</kbd> {t('king.hint.lock')}
        </span>
        <span>
          <kbd>{keyLabel(k.backToRts)}</kbd> {t('king.hint.back')}
        </span>
      </div>
      {radial.value.open && <Radial pick={radial.value.pick} />}
    </>
  );
}

function Radial({ pick }: { pick: number }) {
  const R = 110;
  return (
    <div class="radial">
      {RADIAL.map((item, i) => {
        const a = (i / RADIAL.length) * Math.PI * 2;
        const x = Math.sin(a) * R;
        const y = -Math.cos(a) * R;
        const off = RADIAL_DISABLED.has(item);
        return (
          <div
            key={item}
            class={`radial-item${i === pick ? ' on' : ''}${off ? ' off' : ''}`}
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            <i class={`ord ord-r-${item}`} />
            <span>{t(`radial.${item}`)}</span>
          </div>
        );
      })}
      <div class="radial-center">{t('radial.title')}</div>
    </div>
  );
}
