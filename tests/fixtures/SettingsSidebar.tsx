import { effect, host, Storage } from 'nsh';
import { Window } from 'nsh/desktop';

import './SettingsApp';
import { dockBusy } from '../../src/app/dock';
import { openTranslateWindow } from '../../src/windows/translate/open';

host.on('watch-dock-toggle', () => {
  const settings = Window.get('main')!;
  let requests = 0;
  effect(() => {
    if (dockBusy()) void Storage.setItem('dock-requests', String(++requests));
  });
  effect(() => {
    if (!settings.state()?.visible)
      void Storage.setItem('settings-hidden', 'true');
  });
});
host.on('open-translate', openTranslateWindow);
setTimeout(openTranslateWindow, 0);
