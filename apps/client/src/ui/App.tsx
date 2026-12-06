import { signal } from '@preact/signals';
import { MainMenu } from './MainMenu';
import { SettingsScreen } from './SettingsScreen';

export type Screen = { id: 'menu' } | { id: 'settings' };

export const screen = signal<Screen>({ id: 'menu' });

export function App() {
  const s = screen.value;
  switch (s.id) {
    case 'menu':
      return <MainMenu />;
    case 'settings':
      return <SettingsScreen />;
  }
}
