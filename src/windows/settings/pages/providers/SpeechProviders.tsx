import { Volume2 } from 'lucide';
import { Scroll, signal } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import {
  Settings,
  type SpeechProvider,
  speechProviders,
  systemSpeechSupported,
} from '../../../../feature/settings';
import { useSettingsPage } from '../../hooks/use-settings-page';

function disabled(provider: SpeechProvider) {
  return provider === 'system' && !systemSpeechSupported;
}

export function SpeechProviders() {
  const { ready, error, run } = useSettingsPage();
  const pending = signal(false);

  async function save(provider: SpeechProvider) {
    if (pending()) return;
    pending.set(true);
    try {
      await run(() => Settings.setSpeechProvider(provider));
    } finally {
      pending.set(false);
    }
  }

  return (
    <Scroll
      testID="speech-providers"
      class="min-h-0 flex-1 p-1"
      contentClass="gap-2"
    >
      <Item variant="outline">
        <ItemMedia variant="icon">
          <Icon icon={Volume2} size={18} tint={colors.foreground} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>朗读服务</ItemTitle>
          <ItemDescription>
            点击朗读时，在线服务会收到当前文本。有道按段朗读，单段最多 600
            字符。
            {!systemSpeechSupported && '系统朗读仅在 macOS 可用。'}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Select
            value={Settings.current()?.speechProvider ?? null}
            placeholder="选择朗读服务"
            disabled={!ready() || pending()}
            onValueChange={(value) => {
              const option = speechProviders.find(
                (item) => item.value === value,
              );
              if (option && !disabled(option.value)) {
                void save(option.value);
              }
            }}
          >
            <SelectTrigger
              testID="speech-provider"
              accessibilityLabel="朗读服务"
            />
            <SelectContent cover={false}>
              <Each of={speechProviders}>
                {(item) => (
                  <SelectItem
                    value={item().value}
                    disabled={disabled(item().value)}
                  >
                    {item().title}
                  </SelectItem>
                )}
              </Each>
            </SelectContent>
          </Select>
        </ItemActions>
      </Item>
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
    </Scroll>
  );
}
