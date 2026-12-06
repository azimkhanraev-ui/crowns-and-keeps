import { useState } from 'preact/hooks';
import { LANGS } from '@ck/shared';
import { lang, setLang, t } from '../i18n';
import { screen } from './App';
import {
  DEFAULT_SERVER_URL,
  QUALITIES,
  getQuality,
  getServerUrl,
  isValidServerUrl,
  setQuality,
  setServerUrl,
  type QualitySetting,
} from '../config';
import { ACTIONS, DEFAULT_KEYS, controls, keyLabel, saveControls, type Action } from '../game/controls';

const LANG_NAMES = { ru: 'Русский', en: 'English' } as const;

export function SettingsScreen() {
  const [server, setServer] = useState(getServerUrl());
  const valid = isValidServerUrl(server);
  const [quality, setQ] = useState(getQuality());
  return (
    <div class="menu-screen">
      <div class="parchment menu-card settings">
        <h2 class="title">{t('menu.settings')}</h2>
        <label class="field">
          <span>{t('settings.language')}</span>
          <select
            value={lang.value}
            onChange={(e) => setLang((e.target as HTMLSelectElement).value as 'ru' | 'en')}
          >
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {LANG_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span>{t('settings.quality')}</span>
          <select
            value={quality}
            onChange={(e) => {
              const q = (e.target as HTMLSelectElement).value as QualitySetting;
              setQ(q);
              setQuality(q);
            }}
          >
            {QUALITIES.map((q) => (
              <option key={q} value={q}>
                {t(`quality.${q}`)}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span>{t('settings.server')}</span>
          <input
            type="text"
            spellcheck={false}
            value={server}
            placeholder={DEFAULT_SERVER_URL}
            onInput={(e) => setServer((e.target as HTMLInputElement).value)}
            onChange={() => valid && setServerUrl(server)}
          />
        </label>
        {!valid && <p class="error">{t('settings.serverInvalid')}</p>}
        <div class="row">
          <button
            class="btn secondary small"
            onClick={() => {
              setServer(DEFAULT_SERVER_URL);
              setServerUrl(DEFAULT_SERVER_URL);
            }}
          >
            {t('settings.serverReset')}
          </button>
        </div>
        <ControlsSettings />
        <button
          class="btn"
          onClick={() => {
            if (valid) setServerUrl(server);
            screen.value = { id: 'menu' };
          }}
        >
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}

/** Управление королём: чувствительность, инверсия, поле зрения, переназначение клавиш */
function ControlsSettings() {
  const c = controls.value;
  const [wait, setWait] = useState<Action | null>(null);
  const bind = (a: Action) => {
    setWait(a);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      window.removeEventListener('keydown', onKey, true);
      setWait(null);
      if (e.code === 'Escape') return;
      saveControls({ ...controls.value, keys: { ...controls.value.keys, [a]: e.code } });
    };
    window.addEventListener('keydown', onKey, true);
  };
  return (
    <>
      <h3 class="settings-sub">{t('settings.controls')}</h3>
      <label class="field">
        <span>
          {t('settings.sensitivity')}: {c.sensitivity.toFixed(1)}
        </span>
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.1}
          value={c.sensitivity}
          onInput={(e) => saveControls({ ...c, sensitivity: Number((e.target as HTMLInputElement).value) })}
        />
      </label>
      <label class="field">
        <span>
          {t('settings.fov')}: {c.fov}°
        </span>
        <input
          type="range"
          min={50}
          max={95}
          step={1}
          value={c.fov}
          onInput={(e) => saveControls({ ...c, fov: Number((e.target as HTMLInputElement).value) })}
        />
      </label>
      <label class="field check">
        <input
          type="checkbox"
          checked={c.invertY}
          onChange={(e) => saveControls({ ...c, invertY: (e.target as HTMLInputElement).checked })}
        />
        <span>{t('settings.invertY')}</span>
      </label>
      <div class="keybinds">
        {ACTIONS.filter((a) => !a.startsWith('weapon')).map((a) => (
          <div key={a} class="keybind">
            <span>{t(`action.${a}`)}</span>
            <button class={`btn secondary small${wait === a ? ' on' : ''}`} onClick={() => bind(a)}>
              {wait === a ? t('settings.pressKey') : keyLabel(c.keys[a])}
            </button>
          </div>
        ))}
      </div>
      <div class="row">
        <button
          class="btn secondary small"
          onClick={() => saveControls({ keys: { ...DEFAULT_KEYS }, sensitivity: 1, invertY: false, fov: 65 })}
        >
          {t('settings.controlsReset')}
        </button>
      </div>
    </>
  );
}
