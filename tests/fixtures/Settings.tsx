import { host, keymap, mount, signal, Text, View } from 'nsh';

import { Button } from '@/components/ui/button';

import {
  captureShortcutKeys,
  Settings,
  SettingsError,
} from '../../src/feature/settings';
import { provider } from './provider-config';

function SettingsFixture() {
  const status = signal('{}');

  async function reportSettings(
    readSettings: () => ReturnType<typeof Settings.read>,
  ) {
    try {
      status.set(JSON.stringify({ settings: await readSettings() }));
    } catch (error) {
      status.set(
        JSON.stringify({
          code: error instanceof SettingsError ? error.code : 'INTERNAL',
        }),
      );
    }
  }

  async function update() {
    const { first, target } = host.params;
    const id = typeof target === 'string' ? target : 'toggle-translate';
    const updates = [
      first === null
        ? Settings.resetShortcut(id)
        : Settings.setShortcut(
            id,
            typeof first === 'string' ? first : 'Command+Alt+K',
          ),
      Settings.setShortcutEnabled(id, false),
    ];
    const latest = Settings.read();
    const results = await Promise.allSettled(updates);
    const settings = await latest;
    status.set(
      JSON.stringify({
        results: results.map((result) =>
          result.status === 'fulfilled'
            ? { status: result.status }
            : {
                status: result.status,
                code:
                  result.reason instanceof SettingsError
                    ? result.reason.code
                    : 'INTERNAL',
              },
        ),
        settings,
      }),
    );
  }

  async function updateModules() {
    await Promise.all([
      Settings.setAppearance({ mode: 'dark' }),
      Settings.setSpeechProvider('bing'),
      Settings.selectTranslationPrompt('natural'),
      Settings.setShortcutEnabled('toggle-translate', false),
      Settings.saveProfile('one', provider('one', '测试'), true, 'test-key'),
      Settings.setAppearance({ accent: 'blue' }),
    ]);
    await reportSettings(Settings.read);
  }

  function checkCaptureKeys() {
    const keys = captureShortcutKeys();
    try {
      const stop = keymap.bind(
        Object.fromEntries(keys.map((key) => [key, () => {}])),
      );
      stop();
      status.set(
        JSON.stringify({
          unique: new Set(keys).size === keys.length,
          navigationExcluded: ['escape', 'tab', 'shift+tab'].every(
            (key) => !keys.includes(key),
          ),
          lastFunctionKey: keys.includes('ctrl+alt+shift+cmd+f24'),
        }),
      );
    } catch {
      status.set(JSON.stringify({ error: '键表包含无效或系统保留组合' }));
    }
  }

  return (
    <View>
      <Button testID="read" onPress={() => reportSettings(Settings.read)}>
        读取配置
      </Button>
      <Button
        testID="load-shared"
        onPress={() =>
          reportSettings(async () => {
            const [settings] = await Promise.all([
              Settings.load(),
              Settings.load(),
            ]);
            return settings;
          })
        }
      >
        并发加载配置
      </Button>
      <Button
        testID="save-speech"
        onPress={() => reportSettings(() => Settings.setSpeechProvider('bing'))}
      >
        保存朗读
      </Button>
      <Button
        testID="save-prompt"
        onPress={() =>
          reportSettings(() => Settings.selectTranslationPrompt('natural'))
        }
      >
        选择提示词
      </Button>
      <Button
        testID="save-dictionary"
        onPress={() =>
          reportSettings(() =>
            Settings.selectDictionaryPrompt('dictionary-daily'),
          )
        }
      >
        选择词典模板
      </Button>
      <Button
        testID="save-profile"
        onPress={() =>
          reportSettings(async () => {
            await Settings.saveProfile(
              'one',
              provider('one', '测试'),
              true,
              'test-key',
            );
            return Settings.read();
          })
        }
      >
        保存服务商
      </Button>
      <Button testID="update" onPress={update}>
        同时保存两项
      </Button>
      <Button testID="update-modules" onPress={updateModules}>
        并发保存不同模块
      </Button>
      <Button testID="check-keys" onPress={checkCaptureKeys}>
        校验键表
      </Button>
      <Text>{`配置状态 ${status()}`}</Text>
    </View>
  );
}

mount(SettingsFixture);
