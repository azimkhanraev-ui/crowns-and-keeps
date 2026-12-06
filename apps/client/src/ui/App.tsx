import { signal } from '@preact/signals';
import type { MatchSettings } from '@ck/shared';
import { MainMenu } from './MainMenu';
import { SettingsScreen } from './SettingsScreen';
import { SkirmishScreen } from './SkirmishScreen';
import { GameScreen } from './GameScreen';
import { Toast } from './Toast';

export type Screen =
  { id: 'menu' } | { id: 'settings' } | { id: 'skirmish' } | { id: 'game'; settings: MatchSettings };

export const screen = signal<Screen>({ id: 'menu' });

function Current() {
  const s = screen.value;
  switch (s.id) {
    case 'menu':
      return <MainMenu />;
    case 'settings':
      return <SettingsScreen />;
    case 'skirmish':
      return <SkirmishScreen />;
    case 'game':
      return <GameScreen settings={s.settings} />;
  }
}

export function App() {
  return (
    <>
      <Current />
      <Toast />
    </>
  );
}
