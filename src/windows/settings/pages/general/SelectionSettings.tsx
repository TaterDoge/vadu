import { signal, Text, View } from 'nsh';
import { Slider } from 'nsh/base';

import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectTrigger } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

import {
  type GeneralSettings,
  maxSelectionMinLength,
} from '../../../../feature/settings/general/config';
import { detectableLanguages } from '../../../../language-detection';
import { getLanguage } from '../../../../languages';

const noFilter = 'all';
const languageOptions = [
  { value: noFilter, title: '不过滤' },
  ...detectableLanguages.map((value) => ({
    value,
    title: getLanguage(value).title,
  })),
];

export function SelectionSettings(props: {
  settings: GeneralSettings;
  ready: boolean;
  save: (patch: Partial<GeneralSettings>) => Promise<boolean>;
}) {
  const draftLength = signal<number>();
  const disabled = () => !props.ready || !props.settings.selectionTranslation;
  const length = () => draftLength() ?? props.settings.selectionMinLength;

  async function saveLength(value: number | [number, number]) {
    if (typeof value !== 'number') return;
    await props.save({ selectionMinLength: value });
    if (draftLength() === value) draftLength.set(undefined);
  }

  return (
    <View role="group" accessibilityLabel="划词翻译" class="gap-3">
      <Text
        role="header"
        accessibilityLevel={2}
        class="text-sm font-semibold text-foreground"
      >
        划词翻译
      </Text>
      <Card>
        <CardContent class="gap-2">
          <Switch
            testID="selection-translation"
            size="sm"
            accessibilityLabel="划词后显示翻译图标"
            checked={props.settings.selectionTranslation}
            disabled={!props.ready}
            onChange={({ checked }) =>
              void props.save({ selectionTranslation: checked })
            }
          >
            划词后显示翻译图标
          </Switch>
          <View class="flex-row flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <Text class="text-sm text-foreground">排除语言</Text>
            <Select
              value={props.settings.selectionExcludedLanguage ?? noFilter}
              disabled={disabled()}
              onChange={({ value }) => {
                if (value === noFilter) {
                  void props.save({ selectionExcludedLanguage: null });
                } else {
                  const language = detectableLanguages.find(
                    (code) => code === value,
                  );
                  if (language)
                    void props.save({ selectionExcludedLanguage: language });
                }
              }}
            >
              <SelectTrigger
                testID="selection-excluded-language"
                accessibilityLabel="排除语言"
                style={{ minWidth: 136 }}
              />
              <SelectContent items={languageOptions} cover={false} />
            </Select>
          </View>
          <View class="flex-row flex-wrap items-center gap-3 border-t border-border pt-2">
            <Text class="text-sm text-foreground">最小字符长度</Text>
            <Slider
              testID="selection-min-length"
              accessibilityLabel="最小字符长度"
              value={length()}
              min={0}
              max={maxSelectionMinLength}
              step={1}
              disabled={disabled()}
              class="min-w-24 flex-1 disabled:opacity-50"
              trackClass="h-8 cursor-pointer justify-center px-2"
              indicatorClass="h-1.5 rounded-full bg-muted"
              rangeClass="rounded-full bg-primary"
              thumbClass="size-4 rounded-full border border-ring bg-background focus-visible:outline-3 focus-visible:outline-ring/50"
              onChange={({ value }) => {
                if (typeof value === 'number') draftLength.set(value);
              }}
              onChangeEnd={({ value }) => void saveLength(value)}
            />
            <Text class="min-w-6 text-right text-sm text-muted-foreground">
              {length()}
            </Text>
          </View>
          <View class="gap-1 border-t border-border pt-2">
            <Switch
              testID="selection-click-only"
              size="sm"
              accessibilityLabel="仅点击图标触发"
              checked={props.settings.selectionClickOnly}
              disabled={disabled()}
              onChange={({ checked }) =>
                void props.save({ selectionClickOnly: checked })
              }
            >
              仅点击图标触发
            </Switch>
            <Text class="text-xs leading-5 text-muted-foreground">
              需辅助功能权限。悬停可填入原文，点击会提交翻译。仅点击模式下，设置窗口隐藏后才会显示图标。
            </Text>
          </View>
        </CardContent>
      </Card>
    </View>
  );
}
