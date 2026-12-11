import { cleanup, mount, UrlScheme } from 'nsh';
import { Application, Window } from 'nsh/desktop';

import { Settings } from './src/feature/settings';
import { setupTheme } from './src/feature/settings/appearance/theme';
import { setupShortcuts } from './src/feature/settings/shortcuts/runtime';
import { setupTray } from './src/tray';
import { setupSelectionTranslation } from './src/windows/selection/SelectionIcon';
import {
  hideSettings,
  openSettings,
  settingsFocusChanged,
  settingsOpen,
} from './src/windows/settings/open';
import { SettingsWindow } from './src/windows/settings/SettingsWindow';
import { translateFromUrl } from './src/windows/translate/url';

const linkReopenDelay = 100;

function App() {
  Application.setQuitMode('explicit');
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let openingLink = false;

  // NSH 打开链接时也会投递 reopen，两个事件的顺序因平台而异。
  // 登录项启动属于首次启动，不派发 reopen，因此无需额外区分来源。
  // shortcut: 被 NSH 拒绝的链接只剩 reopen，待上游提供事件来源后按来源区分。
  cleanup(
    Application.on('reopen', () => {
      if (openingLink) return;
      clearTimeout(reopenTimer);
      reopenTimer = setTimeout(openSettings, linkReopenDelay);
    }),
  );
  cleanup(
    UrlScheme.on('open', ({ url }) => {
      clearTimeout(reopenTimer);
      openingLink = true;
      reopenTimer = setTimeout(() => {
        openingLink = false;
      }, linkReopenDelay);
      translateFromUrl(url);
    }),
  );
  cleanup(() => clearTimeout(reopenTimer));

  setupTray();
  setupTheme();
  setupShortcuts(Settings.load());
  setupSelectionTranslation();

  return (
    <Window
      id="main"
      level="floating"
      open={settingsOpen()}
      defaultSize={{ width: 960, height: 620 }}
      titleBar={{ style: 'hidden', height: 52 }}
      closeOnPress={false}
      onClosePress={hideSettings}
      onFocusChange={({ focused }) => settingsFocusChanged(focused)}
    >
      <SettingsWindow />
    </Window>
  );
}

mount(App);
