import { signal, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { useSettingsPage } from '../../hooks/use-settings-page';
import { OcrSettings } from './OcrSettings';
import { ProviderWorkspace } from './ProviderWorkspace';
import { SpeechProviders } from './SpeechProviders';
import { UtilityModelSettings } from './UtilityModelSettings';

const capabilities = ['翻译', '工具模型', '识别', '朗读'] as const;

export function ProvidersPage() {
  const capability = signal<(typeof capabilities)[number]>('翻译');
  const { ready, error } = useSettingsPage('无法读取翻译服务商配置。');

  return (
    <View
      testID="settings-providers-page"
      class="min-h-0 min-w-0 flex-1 gap-3 p-1"
    >
      <If
        when={!error()}
        else={
          <Alert variant="destructive">
            <AlertDescription>{error()}</AlertDescription>
          </Alert>
        }
      >
        <Tabs
          value={capability()}
          style={{ alignSelf: 'center', flexShrink: 0 }}
        >
          <TabsList accessibilityLabel="服务商类别">
            <Each of={capabilities}>
              {(item) => (
                <TabsTrigger
                  accessibilityLabel={item()}
                  value={item()}
                  onPress={() => capability.set(item())}
                >
                  {item()}
                </TabsTrigger>
              )}
            </Each>
          </TabsList>
        </Tabs>
        <If when={capability() === '朗读'}>
          <SpeechProviders />
        </If>
        <If when={capability() === '工具模型'}>
          <UtilityModelSettings />
        </If>
        <If when={capability() === '识别'}>
          <OcrSettings />
        </If>
        <If when={capability() === '翻译' && ready()}>
          <ProviderWorkspace />
        </If>
      </If>
    </View>
  );
}
