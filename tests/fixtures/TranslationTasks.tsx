import { cleanup, host, mount, signal, Text } from 'nsh';

import { Translation } from '../../src/api/translation-task';
import { Settings } from '../../src/feature/settings';
import type { ProviderProfile } from '../../src/feature/settings/providers/config';
import {
  openTranslateWindow,
  translateText,
} from '../../src/windows/translate/open';

function TranslationTasks() {
  const events = signal<string[]>([]);
  const record = (event: string) => events.set([...events(), event]);
  const start = Translation.start;
  Translation.start = (input, onEvent) =>
    start(input, (event) => {
      record(`${event.requestId}:${event.type}`);
      onEvent(event);
    });
  cleanup(() => {
    Translation.start = start;
  });

  host.on<string>('select-prompt', async (id) => {
    await Settings.selectTranslationPrompt(id);
  });
  host.on('disable-utility', async () => {
    await Settings.setUtilityModel(null);
  });
  host.on<{ id: string; changes: Partial<ProviderProfile> }>(
    'change-profile',
    async ({ id, changes }) => {
      await Settings.saveProfile(
        id,
        changes,
        false,
        changes.baseUrl ? 'fixture-key' : null,
      );
    },
  );
  host.on<string>('remove-profile', async (id) => {
    await Settings.removeProfile(id);
  });
  host.on('open-translate', openTranslateWindow);
  host.on<string>('translate-text', translateText);
  host.on<
    | string
    | {
        id: string;
        model?: string;
        cancelOnDelta?: boolean;
        text?: string;
        source?: string;
      }
  >('start', (input) => {
    const id = typeof input === 'string' ? input : input.id;
    const failure = Translation.start(
      {
        requestId: id,
        profileId: 'ready',
        model:
          (typeof input === 'string' ? undefined : input.model) ?? 'demo-model',
        text: (typeof input === 'string' ? undefined : input.text) ?? '示例',
        source: typeof input === 'string' ? undefined : input.source,
        target: 'ja',
      },
      (event) => {
        if (
          typeof input !== 'string' &&
          input.cancelOnDelta &&
          event.type === 'delta'
        ) {
          Translation.cancel(id);
        }
      },
    );
    if (failure) record(`${id}:${failure.code}`);
  });
  host.on<string>('cancel', Translation.cancel);
  return <Text>{`任务事件 ${JSON.stringify(events())}`}</Text>;
}

mount(TranslationTasks);
