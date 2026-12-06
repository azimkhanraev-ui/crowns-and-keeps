import { useState } from 'preact/hooks';
import { LANGS } from '@ck/shared';
import { lang, setLang, t } from '../i18n';
import { screen } from './App';
import { DEFAULT_SERVER_URL, getServerUrl, isValidServerUrl, setServerUrl } from '../config';

const LANG_NAMES = { ru: 'Русский', en: 'English' } as const;

export function SettingsScreen() {
  const [server, setServer] = useState(getServerUrl());
  const valid = isValidServerUrl(server);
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
