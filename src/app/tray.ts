import { cleanup } from 'nsh';
import { Tray } from 'nsh/desktop';

import trayIcon from '@/assets/tray-translate.svg';

import { openSettings } from '../windows/settings/open';

export function setupTray() {
  Tray.set({
    icon: trayIcon,
    tooltip: 'Vadu',
    menu: [
      { label: '打开设置', onSelect: openSettings },
      { type: 'separator' },
      { label: '退出', role: 'quit' },
    ],
  });
  cleanup(() => Tray.set(null));
}
