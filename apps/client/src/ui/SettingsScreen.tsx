import { LANGS } from '@ck/shared';
import { lang, setLang, t } from '../i18n';
import { screen } from './App';

const LANG_NAMES = { ru: 'Русский', en: 'English' } as const;

export function SettingsScreen() {
  return (
    <div class="menu-screen">
      <div class="parchment menu-card">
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
        <button class="btn" onClick={() => (screen.value = { id: 'menu' })}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
