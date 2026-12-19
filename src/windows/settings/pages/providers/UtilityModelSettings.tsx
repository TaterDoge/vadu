import { Cpu } from 'lucide';
import { computed, Scroll, signal, Text } from 'nsh';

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

import { Settings } from '../../../../feature/settings';
import type { UtilityModel } from '../../../../feature/settings/providers/config';
import { useSettingsPage } from '../../hooks/use-settings-page';

const disabledValue = 'disabled';

function optionValue(reference: UtilityModel) {
  return reference
    ? JSON.stringify([reference.profileId, reference.model])
    : disabledValue;
}

export function UtilityModelSettings() {
  const { ready, error, run } = useSettingsPage('工具模型设置未保存，请重试。');
  const pending = signal(false);
  const reference = () => Settings.current()?.utilityModel ?? null;
  const models = computed(() =>
    (Settings.current()?.profiles ?? [])
      .filter((profile) => profile.enabled)
      .flatMap((profile) =>
        profile.model.map((model) => ({
          value: optionValue({ profileId: profile.id, model }),
          title: profile.name + ' · ' + model,
          reference: { profileId: profile.id, model },
        })),
      ),
  );

  async function save(value: string | null) {
    if (pending()) return;
    const option = models().find((item) => item.value === value);
    if (!option && value !== disabledValue) return;
    pending.set(true);
    try {
      await run(() => Settings.setUtilityModel(option?.reference ?? null));
    } finally {
      pending.set(false);
    }
  }

  return (
    <Scroll
      testID="utility-model-settings"
      accessibilityLabel="工具模型设置"
      class="min-h-0 min-w-0 flex-1 p-1"
      contentClass="gap-2"
    >
      <Item variant="outline">
        <ItemMedia variant="icon">
          <Icon icon={Cpu} size={18} tint={colors.foreground} />
        </ItemMedia>
        <ItemContent style={{ flexBasis: 180 }}>
          <ItemTitle role="header" accessibilityLevel={2}>
            工具模型
          </ItemTitle>
          <ItemDescription>判断应查词还是翻译。</ItemDescription>
        </ItemContent>
        <ItemActions style={{ flexBasis: 256, flexGrow: 1, flexShrink: 1 }}>
          <Select
            value={optionValue(reference())}
            disabled={!ready() || pending()}
            placeholder="未启用"
            onValueChange={(value) => void save(value)}
          >
            <SelectTrigger
              testID="utility-model"
              accessibilityLabel="选择工具模型"
              style={{ width: '100%' }}
            />
            <SelectContent cover={false} align="end" minWidth={360}>
              <SelectItem value={disabledValue}>未启用</SelectItem>
              <Each of={models()}>
                {(item) => (
                  <SelectItem value={item().value}>{item().title}</SelectItem>
                )}
              </Each>
            </SelectContent>
          </Select>
        </ItemActions>
      </Item>
      <If when={!models().length}>
        <Text
          testID="utility-model-empty"
          class="text-xs leading-4 text-muted-foreground"
        >
          还没有已启用且包含模型的服务商。请先在「翻译」页签中添加并启用服务商和模型。
        </Text>
      </If>
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
    </Scroll>
  );
}
