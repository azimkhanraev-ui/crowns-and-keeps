import { signal } from '@preact/signals';
import { MainMenu } from './MainMenu';
import { SettingsScreen } from './SettingsScreen';
import { Toast } from './Toast';

export type Screen = { id: 'menu' } | { id: 'settings' };

export const screen = signal<Screen>({ id: 'menu' });

function Current() {
  switch (screen.value.id) {
    case 'menu':
      return <MainMenu />;
    case 'settings':
      return <SettingsScreen />;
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
