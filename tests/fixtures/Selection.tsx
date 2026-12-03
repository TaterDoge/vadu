import { cleanup, host, mount, signal, View } from 'nsh';
import { Window } from 'nsh/desktop';
import type { TextSelection } from 'vadu-pointer';

import { Settings } from '../../src/feature/settings';
import { setupSelectionTranslation } from '../../src/windows/selection/SelectionIcon';
import { openTranslateWindow } from '../../src/windows/translate/TranslateWindow';

function SelectionFixture() {
  let last: TextSelection | null = null;
  let granted = true;
  const mainOpen = signal(false);
  cleanup(
    host.on<TextSelection | null>('selection', (value) => {
      last = value;
    }),
  );
  cleanup(
    host.on('revoke', () => {
      granted = false;
    }),
  );
  cleanup(host.on('show-main', () => mainOpen.set(true)));
  cleanup(host.on('open-translate', openTranslateWindow));
  cleanup(host.on('hide-main', () => Window.get('main')?.hide()));
  cleanup(
    host.on('disable-selection', () => {
      void Settings.setGeneral({
        selectionTranslation: false,
        selectionShortcutPrefill: false,
      });
    }),
  );
  setupSelectionTranslation({
    start: () => granted,
    stop: () => {
      last = null;
    },
    current: () => last,
    take: (id) => {
      if (!granted || last?.id !== id) return null;
      const selection = last;
      last = null;
      return selection;
    },
  });
  void Settings.read();
  return (
    <Window id="main" open={mainOpen()}>
      <View />
    </Window>
  );
}

mount(SelectionFixture);
