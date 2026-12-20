import { cleanup, mount, UrlScheme } from 'nsh';
import { Application, Window } from 'nsh/desktop';

import { setupDock } from './src/app/dock';
import { setupShortcuts } from './src/app/shortcuts';
import { setupTray } from './src/app/tray';
import { Settings } from './src/feature/settings';
import { setupTheme } from './src/feature/settings/appearance/theme';
import { setupSelectionTranslation } from './src/windows/selection/SelectionIcon';
import {
  hideSettings,
  openSettings,
  settingsFocusChanged,
  settingsOpen,
} from './src/windows/settings/open';
import { SettingsWindow } from './src/windows/settings/SettingsWindow';
import { translateWindowId } from './src/windows/translate/translate-window-store';
import { translateFromUrl } from './src/windows/translate/url';

const linkReopenDelay = 100;

function App() {
  Application.setQuitMode('explicit');
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let openingLink = false;

  // NSH 打开链接时也会投递 reopen，两个事件的顺序因平台而异。
  // 登录项启动不派发 reopen。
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
  setupDock();
  setupTheme();
  // 仅创建配置的这次启动主动弹窗，未完成引导的后续启动仍保持静默。
  const settings = Settings.load(() => {
    if (openingLink || reopenTimer !== undefined) return;
    reopenTimer = setTimeout(() => {
      if (settingsOpen() || Window.get(translateWindowId)?.state()?.visible)
        return;
      openSettings();
    }, linkReopenDelay);
  });
  setupShortcuts(settings);
  setupSelectionTranslation();

  return (
    <Window
      id="main"
      level="floating"
      open={settingsOpen()}
      defaultSize={{ width: 960, height: 620 }}
      frame="none"
      transparent
      closeOnPress={false}
      onClosePress={hideSettings}
      onFocusChange={({ focused }) => settingsFocusChanged(focused)}
    >
      <SettingsWindow />
    </Window>
  );
}

mount(App);
