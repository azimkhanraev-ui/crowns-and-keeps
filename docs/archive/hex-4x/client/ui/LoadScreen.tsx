import { t, lang } from '../i18n';
import { screen } from './App';
import { loadFromJson, loadFromSlot, slotMeta } from '../game/store';

export function LoadScreen() {
  const meta = slotMeta();
  const go = async (p: Promise<boolean>) => {
    if (await p) screen.value = { id: 'game' };
  };
  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) await go(loadFromJson(await f.text()));
  };
  return (
    <div class="menu-screen">
      <div class="parchment menu-card">
        <h2 class="title">{t('menu.load')}</h2>
        {meta ? (
          <div class="save-slot">
            <div>
              {t('load.slot', {
                turn: meta.turn,
                size: meta.mapSize,
                date: new Date(meta.savedAt).toLocaleString(lang.value),
              })}
            </div>
            <button class="btn" onClick={() => go(loadFromSlot())}>
              {t('load.continue')}
            </button>
          </div>
        ) : (
          <p class="subtitle">{t('load.empty')}</p>
        )}
        <label class="btn secondary file-btn">
          {t('load.fromFile')}
          <input type="file" accept=".ckgame,.json" onChange={onFile} hidden />
        </label>
        <button class="btn secondary" onClick={() => (screen.value = { id: 'menu' })}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
