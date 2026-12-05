import { randomUUID } from 'crypto';

import { cleanup, computed, signal, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { Settings, settingsErrorMessage } from '../../../../feature/settings';
import { OcrSettings } from './OcrSettings';
import { ProviderEditor } from './ProviderEditor';
import { ProviderList } from './ProviderList';
import { ProviderWorkspace } from './ProviderWorkspace';
import { SpeechProviders } from './SpeechProviders';

const capabilities = ['翻译', '识别', '朗读'] as const;
export type Capability = (typeof capabilities)[number];

export function ProvidersPage() {
  const capability = signal<Capability>('翻译');
  const query = signal('');
  const filter = signal('all');
  const selectedId = signal('');
  const compact = signal(false);
  const error = signal('');
  const providers = () => Settings.current()?.profiles ?? [];
  const visibleProviders = computed(() => {
    if (capability() !== '翻译') return [];
    const name = query().trim().toLowerCase();
    const status = filter();
    return providers().filter(
      (p) =>
        p.name.toLowerCase().includes(name) &&
        (status === 'all' || p.enabled === (status === 'enabled')),
    );
  });
  let mounted = true;
  cleanup(() => {
    mounted = false;
  });

  void Settings.read().then(
    ({ profiles }) => {
      if (mounted && !selectedId()) selectedId.set(profiles[0]?.id ?? '');
    },
    (cause) => {
      if (mounted)
        error.set(settingsErrorMessage(cause, '无法读取翻译服务商配置。'));
    },
  );

  function select(id: string) {
    selectedId.set(id);
  }

  function selectCapability(value: Capability) {
    if (value === capability()) return;
    capability.set(value);
    query.set('');
    filter.set('all');
    select(visibleProviders()[0]?.id ?? '');
  }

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
                  onPress={() => selectCapability(item())}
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
        <If when={capability() === '识别'}>
          <OcrSettings />
        </If>
        <If when={capability() === '翻译'}>
          <ProviderWorkspace
            providers={visibleProviders}
            capability={capability}
            compact={compact}
            query={query}
            filter={filter}
            selectedId={selectedId}
            onSelect={select}
            onAdd={() => select(randomUUID())}
            onCreated={() => {
              query.set('');
              filter.set('all');
            }}
            onDeleted={() => select(visibleProviders()[0]?.id ?? '')}
          />
        </If>
      </If>
    </View>
  );
}
