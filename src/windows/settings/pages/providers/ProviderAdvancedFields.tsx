import { computed, signal, Text, View } from 'nsh';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Editor } from '@/components/ui/editor';
import { Input } from '@/components/ui/input';
import { NumberInput } from '@/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { RowGroup } from '@/lib/ui/rows';

import {
  hasManualThinking,
  matchThinking,
} from '../../../../api/model-options';
import { findModels } from '../../../../feature/models/catalog';
import { Settings } from '../../../../feature/settings';
import type { ProviderProfile } from '../../../../feature/settings/providers/config';
import {
  thinkingForModel,
  type ThinkingPreset,
  thinkingPresets,
} from '../../../../feature/settings/providers/thinking';
import { isRecord } from '../../../../lib/utils/record';
import { hintClass, providerHeadingClass } from './provider-styles';

export type AdvancedFields = Pick<
  ProviderProfile,
  'providerOptions' | 'headers'
> & {
  temperature: number | null;
};
const editorClass = 'h-24 min-w-0';

function automaticHint(model: string, protocol: ProviderProfile['protocol']) {
  const match = matchThinking(findModels(model), protocol);
  switch (match) {
    case 'unknown':
      return '目录未收录，沿用接口默认值';
    case 'conflict':
      return '目录记录不一致，沿用接口默认值';
    case 'unsupported':
      return '没有适用的关闭方式，沿用接口默认值';
    default: {
      const [key, value] = Object.entries(match)[0];
      if (!isRecord(value)) return `${key} = ${value}`;
      const [field, setting] = Object.entries(value)[0];
      return `${key}.${field} = ${setting}`;
    }
  }
}

export function ProviderAdvancedFields(props: {
  protocol: ProviderProfile['protocol'];
  modelThinking: ProviderProfile['modelThinking'];
  models: string[];
  value: AdvancedFields;
  busy: boolean;
  onChange: (patch: Partial<AdvancedFields>) => void;
  onThinkingChange: (model: string, preset: ThinkingPreset) => void;
  onBlur: (field: keyof AdvancedFields) => void;
}) {
  const query = signal('');
  const searchable = () => props.models.length >= 10;
  const visible = computed(() => {
    const term = query().trim().toLowerCase();
    return searchable() && term
      ? props.models.filter((id) => id.toLowerCase().includes(term))
      : props.models;
  });
  const override = computed(() => {
    if (Settings.current()?.general.thinkingStrategy === 'default')
      return '通用设置已关闭「尽量关闭模型思考」，下列预设暂不生效。';
    try {
      const manual: unknown = JSON.parse(
        props.value.providerOptions.trim() || '{}',
      );
      if (!isRecord(manual)) return '请在服务商选项中填写 JSON 对象。';
      if (hasManualThinking(manual))
        return '服务商选项已指定思考参数，优先于下列所有模型预设。';
    } catch {
      return '服务商选项的 JSON 格式无效，修改未生效。';
    }
    return '';
  });
  return (
    <RowGroup>
      <Collapsible>
        {/* 表单没有列表行的额外边距，触发器与输入框同宽才能完整显示焦点环。 */}
        <CollapsibleTrigger
          accessibilityLabel="高级选项"
          style={{ marginHorizontal: 0 }}
        >
          高级选项
        </CollapsibleTrigger>
        <CollapsibleContent
          class="rounded-md bg-muted/50"
          panel={{ start: 8, end: 8 }}
        >
          <View testID="provider-advanced-fields" class="gap-2.5 pt-2">
            <If when={props.models.length > 0}>
              <View class="gap-1.5">
                <Text class={providerHeadingClass}>模型思考</Text>
                <If when={!!override()}>
                  <Text class={hintClass}>{override()}</Text>
                </If>
                <If when={searchable()}>
                  <Input
                    accessibilityLabel="筛选思考设置中的模型"
                    placeholder="按模型 ID 搜索…"
                    value={query()}
                    onValueChange={query.set}
                  />
                </If>
                <If when={!visible().length}>
                  <Text class={hintClass}>没有匹配的模型</Text>
                </If>
                <Each of={visible()}>
                  {(id) => (
                    <View class="flex-row items-center justify-between gap-2">
                      <View class="min-w-0 flex-1 gap-1">
                        <Text
                          class="text-sm text-foreground"
                          style={{ numberOfLines: 2 }}
                        >
                          {id()}
                        </Text>
                        <If
                          when={
                            !override() &&
                            thinkingForModel(props.modelThinking, id()) ===
                              'auto'
                          }
                        >
                          <Text class={hintClass}>
                            {automaticHint(id(), props.protocol)}
                          </Text>
                        </If>
                      </View>
                      <View style={{ width: 200, flexShrink: 1 }}>
                        <Select
                          value={thinkingForModel(props.modelThinking, id())}
                          disabled={props.busy}
                          onValueChange={(value) => {
                            const preset = thinkingPresets.find(
                              (item) => item.value === value,
                            );
                            if (!preset) return;
                            props.onThinkingChange(id(), preset.value);
                          }}
                        >
                          <SelectTrigger
                            style={{ width: '100%' }}
                            accessibilityLabel={`${id()} 的思考参数`}
                          />
                          <SelectContent cover={false} align="end">
                            <Each of={thinkingPresets}>
                              {(item) => (
                                <SelectItem value={item().value}>
                                  {item().title}
                                </SelectItem>
                              )}
                            </Each>
                          </SelectContent>
                        </Select>
                      </View>
                    </View>
                  )}
                </Each>
                <Text class={hintClass}>
                  若接口拒绝组合关闭，请为该模型选择单一格式或「不添加参数」。
                </Text>
              </View>
            </If>
            <View class="gap-1.5">
              <Text class={providerHeadingClass}>温度</Text>
              <NumberInput
                class="ml-0.5"
                accessibilityLabel="温度"
                step={0.1}
                readOnly={props.busy}
                value={props.value.temperature}
                onValueChange={(value) =>
                  props.onChange({ temperature: value })
                }
                onBlur={() => props.onBlur('temperature')}
                style={{ width: 144 }}
              />
              <Text class={hintClass}>
                输入 0 到 1，留空恢复默认值。已知不支持温度的模型将跳过此参数。
              </Text>
            </View>
            <View class="gap-1.5">
              <Text class={providerHeadingClass}>服务商选项</Text>
              <Editor
                accessibilityLabel="服务商选项"
                language="json"
                softWrap
                scrollBeyondLastLine={false}
                placeholder={'{\n  "enable_thinking": false\n}'}
                readOnly={props.busy}
                value={props.value.providerOptions}
                onValueChange={(value) =>
                  props.onChange({ providerOptions: value })
                }
                onBlur={() => props.onBlur('providerOptions')}
                class={editorClass}
              />
              <Text class={hintClass}>
                按服务商文档填写 JSON 对象，例如模型的思考参数。
              </Text>
            </View>
            <View class="gap-1.5">
              <Text class={providerHeadingClass}>请求头</Text>
              <Editor
                accessibilityLabel="请求头"
                language="json"
                softWrap
                scrollBeyondLastLine={false}
                placeholder={'{\n  "X-Client": "vadu"\n}'}
                readOnly={props.busy}
                value={props.value.headers}
                onValueChange={(value) => props.onChange({ headers: value })}
                onBlur={() => props.onBlur('headers')}
                class={editorClass}
              />
              <Text class={hintClass}>
                在 JSON 对象中填写请求头，值用字符串。请勿填写密钥或令牌。
              </Text>
            </View>
          </View>
        </CollapsibleContent>
      </Collapsible>
    </RowGroup>
  );
}
