import { cleanup, host, mount, View } from 'nsh';
import { Window } from 'nsh/desktop';

import { Button } from '@/components/ui/button';

import { Translation } from '../../src/api/translation-task';
import { openSettings } from '../../src/windows/settings/open';
import { SettingsWindow } from '../../src/windows/settings/SettingsWindow';
import { openTranslateWindow } from '../../src/windows/translate/open';
import { setupSettingsFixture } from './setup';

type TranslationEvent = Parameters<Parameters<typeof Translation.start>[1]>[0];

function Windows() {
  setupSettingsFixture();
  let controlledTranslation = false;
  const callbacks = new Map<string, (event: TranslationEvent) => void>();
  const startTranslation = Translation.start;
  Translation.start = (input, onEvent) => {
    if (!controlledTranslation) return startTranslation(input, onEvent);
    callbacks.set(input.requestId, onEvent);
    return null;
  };
  cleanup(() => {
    Translation.start = startTranslation;
  });
  host.on('control-translation-events', () => {
    controlledTranslation = true;
  });
  host.on<string>('translation-delta', (text) => {
    for (const [requestId, onEvent] of callbacks) {
      onEvent({ requestId, type: 'delta', text });
    }
  });
  host.on<string>('translation-done', (text) => {
    for (const [requestId, onEvent] of callbacks) {
      onEvent({ requestId, type: 'done', text });
    }
    callbacks.clear();
  });
  host.on('open-settings', openSettings);
  host.on('hide-settings', () => Window.get('main')?.hide());
  host.on('minimize-settings', () => Window.get('main')?.minimize());
  host.on('open-translate', openTranslateWindow);
  host.on('hide-translate', () => Window.get('translate')?.hide());
  host.on<{ width?: number; height?: number }>('resize-translate', (size) =>
    Window.get('translate')?.setBounds({ size }),
  );
  host.on<{ x: number; y: number }>('move-translate', ({ x, y }) =>
    Window.get('translate')?.setBounds({ origin: { x, y } }),
  );
  return (
    <View class="flex-1">
      <SettingsWindow />
      <Button testID="open-translate" onPress={openTranslateWindow}>
        打开翻译窗口
      </Button>
      <Button
        testID="hide-translate"
        onPress={() => Window.get('translate')?.hide()}
      >
        隐藏翻译窗口
      </Button>
    </View>
  );
}

mount(Windows);
