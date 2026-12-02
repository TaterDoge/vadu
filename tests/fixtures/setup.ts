import { currentWindow } from 'nsh/desktop';

import { Settings } from '../../src/feature/settings';
import { setupTheme } from '../../src/feature/settings/appearance/theme';
import { setupShortcuts } from '../../src/feature/settings/shortcuts/runtime';
import { setupTray } from '../../src/tray';

export function setupSettingsFixture() {
  const window = currentWindow();
  // 夹具没有受控 <Window>，显式让关闭按钮只隐藏窗口。
  window.set({ closeOnPress: false });
  window.on('closePress', () => window.hide());
  setupTray();
  setupTheme();
  setupShortcuts(Settings.read());
}
