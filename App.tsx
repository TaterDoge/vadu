import { cleanup, mount, platform, UrlScheme } from 'nsh';
import { Application, Window } from 'nsh/desktop';

import { setupDock } from './src/app/dock';
import { setupShortcuts } from './src/app/shortcuts';
import { setupTray } from './src/app/tray';
import { setupUpdater } from './src/app/updater';
import { ocrModels } from './src/feature/ocr/models';
import { Settings } from './src/feature/settings';
import { setupTheme } from './src/feature/settings/appearance/theme';
import { setupSelectionTranslation } from './src/windows/selection/SelectionIcon';
import { shouldIntroduce } from './src/windows/settings/first-launch';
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
const macOS = platform.os === 'macos';

function App() {
  Application.setQuitMode('explicit');
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let openingLink = false;

  // NSH 打开链接时也会投递 reopen，两个事件的顺序因平台而异。
  // macOS 的聚焦搜索和程序坞共用 reopen，均不主动弹出设置。
  cleanup(
    Application.on('reopen', () => {
      if (macOS || openingLink) return;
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
  let created = false;
  const settings = Settings.load(() => {
    created = true;
  });
  setupUpdater(settings);
  ocrModels.start();
  void settings
    .then(async () => {
      if (!(await shouldIntroduce(created))) return;
      if (openingLink || reopenTimer !== undefined) return;
      reopenTimer = setTimeout(() => {
        if (settingsOpen() || Window.get(translateWindowId)?.state()?.visible)
          return;
        openSettings();
      }, linkReopenDelay);
    })
    .catch(() => {});
  setupShortcuts(settings);
  setupSelectionTranslation();

  // macOS 上保留隐藏的原生标题栏，让文件面板附在设置窗口上，关闭时焦点回到父窗。
  return (
    <Window
      id="main"
      level="floating"
      open={settingsOpen()}
      defaultSize={{ width: 960, height: 620 }}
      frame={macOS ? 'default' : 'none'}
      titleBar={macOS ? { style: 'hidden', controls: 'app' } : undefined}
      transparent
      closeOnPress={false}
      onClosePress={hideSettings}
      onFocusChange={({ focused }) => {
        settingsFocusChanged(focused);
        if (focused) ocrModels.checkOnFocus();
      }}
    >
      <SettingsWindow />
    </Window>
  );
}

mount(App);
