import { currentWindow } from 'nsh/desktop';

import { Settings } from '../../src/feature/settings';
import { setupTheme } from '../../src/feature/settings/appearance/theme';
import { setupShortcuts } from '../../src/feature/settings/shortcuts/runtime';
import { setupTray } from '../../src/tray';

export function setupSettingsFixture() {
  const window = currentWindow();
  window.on('closePress', () => window.hide());
  setupTray();
  setupTheme();
  setupShortcuts(Settings.read());
}
