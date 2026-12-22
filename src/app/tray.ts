import { cleanup, effect } from 'nsh';
import { Tray } from 'nsh/desktop';

import trayIcon from '@/assets/tray-translate.svg';

import { updater } from '../feature/updater';
import { aboutRequested, openSettings } from '../windows/settings/open';
import { checkManually } from './updater';

export function setupTray() {
  effect(() => {
    const found = updater.update();
    Tray.set({
      icon: trayIcon,
      tooltip: 'Vadu',
      menu: [
        { label: '打开设置', onSelect: openSettings },
        {
          label: found ? `更新 Vadu · ${found.version}` : '检查更新…',
          onSelect: () => {
            aboutRequested.set(true);
            if (!updater.update()) void checkManually();
            openSettings();
          },
        },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    });
  });
  cleanup(() => Tray.set(null));
}
