import { cleanup } from 'nsh';
import { Tray } from 'nsh/desktop';
import { svgDataUri } from 'supernsh-icons';

import { hugeiconsTranslate } from './icons';
import { openSettings } from './windows/settings/open';

export function setupTray() {
  Tray.set({
    icon: svgDataUri(hugeiconsTranslate),
    tooltip: 'Vadu',
    menu: [
      { label: '打开设置', onSelect: openSettings },
      { type: 'separator' },
      { label: '退出', role: 'quit' },
    ],
  });
  cleanup(() => Tray.set(null));
}
