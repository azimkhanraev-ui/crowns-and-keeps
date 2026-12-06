import { signal } from '@preact/signals';
import { MainMenu } from './MainMenu';
import { SettingsScreen } from './SettingsScreen';
import { NewGameScreen } from './NewGameScreen';
import { GameScreen } from './GameScreen';
import { LoadScreen } from './LoadScreen';
import { OnlineScreen } from './OnlineScreen';
import { Toast } from './Toast';

export type Screen =
  | { id: 'menu' }
  | { id: 'settings' }
  | { id: 'newGame' }
  | { id: 'game' }
  | { id: 'load' }
  | { id: 'online' };

export const screen = signal<Screen>({ id: 'menu' });

function Current() {
  switch (screen.value.id) {
    case 'menu':
      return <MainMenu />;
    case 'settings':
      return <SettingsScreen />;
    case 'newGame':
      return <NewGameScreen />;
    case 'game':
      return <GameScreen />;
    case 'load':
      return <LoadScreen />;
    case 'online':
      return <OnlineScreen />;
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
