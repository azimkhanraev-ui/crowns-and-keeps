import { t } from '../i18n';
import { screen } from './App';
import { Crest } from './Crest';
import { APP_VERSION } from '../config';

interface Item {
  key: string;
  action?: () => void;
  stage?: string;
}

export function MainMenu() {
  const items: Item[] = [
    { key: 'menu.skirmish', action: () => (screen.value = { id: 'skirmish' }) },
    { key: 'menu.siege', stage: 'M6' },
    { key: 'menu.online', stage: 'M11' },
    { key: 'menu.tutorial', stage: 'M12' },
    { key: 'menu.load', stage: 'M4' },
    { key: 'menu.settings', action: () => (screen.value = { id: 'settings' }) },
    { key: 'menu.help', stage: 'M12' },
  ];
  return (
    <div class="menu-screen">
      <div class="parchment menu-card">
        <Crest seed="crowns-and-keeps" size={96} />
        <h1 class="title">{t('app.title')}</h1>
        <p class="subtitle">{t('app.subtitle')}</p>
        <nav class="menu-list">
          {items.map((it) => (
            <button
              key={it.key}
              class="btn"
              disabled={!it.action}
              title={it.action ? undefined : t('menu.soon', { stage: it.stage ?? '' })}
              onClick={it.action}
            >
              {t(it.key)}
            </button>
          ))}
        </nav>
        <p class="version">{t('menu.version', { v: APP_VERSION })}</p>
      </div>
    </div>
  );
}
