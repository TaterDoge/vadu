import { cleanup, mount } from 'nsh';
import { Application, Window } from 'nsh/desktop';

import { Settings } from './src/feature/settings';
import { setupTheme } from './src/feature/settings/appearance/theme';
import { setupShortcuts } from './src/feature/settings/shortcuts/runtime';
import { setupTray } from './src/tray';
import { setupSelectionTranslation } from './src/windows/selection/SelectionIcon';
import {
  hideSettings,
  openSettings,
  settingsOpen,
} from './src/windows/settings/open';
import { SettingsWindow } from './src/windows/settings/SettingsWindow';

function App() {
  Application.setQuitMode('explicit');
  cleanup(Application.on('reopen', openSettings));
  setupTray();
  setupTheme();
  setupShortcuts(Settings.load());
  setupSelectionTranslation();

  return (
    <Window
      id="main"
      open={settingsOpen()}
      defaultSize={{ width: 960, height: 620 }}
      titleBar={{ style: 'hidden', height: 52 }}
      closeOnPress={false}
      onClosePress={hideSettings}
      onFocusChange={({ focused }) => {
        if (!focused) hideSettings();
      }}
    >
      <SettingsWindow />
    </Window>
  );
}

mount(App);
