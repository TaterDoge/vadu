import { signal, Text, View } from 'nsh';

import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Slider, SliderValue } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';

import { LanguagePicker } from '../../../../components/LanguagePicker';
import { getLanguage } from '../../../../feature/language/catalog';
import { detectableLanguages } from '../../../../feature/language/detection';
import {
  type GeneralSettings,
  maxSelectionMinLength,
} from '../../../../feature/settings/general/config';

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
          <View class="flex-row items-center justify-between">
            <Text class="text-sm text-foreground">划词后显示翻译图标</Text>
            <Switch
              testID="selection-translation"
              size="sm"
              accessibilityLabel="划词后显示翻译图标"
              checked={props.settings.selectionTranslation}
              disabled={!props.ready}
              onCheckedChange={(checked) =>
                void props.save({ selectionTranslation: checked })
              }
            />
          </View>
          <Separator />
          <View class="flex-row items-center justify-between">
            <Text class="text-sm text-foreground">排除语言</Text>
            <View style={{ width: 200 }}>
              <LanguagePicker
                items={languageOptions}
                value={props.settings.selectionExcludedLanguage ?? noFilter}
                disabled={disabled()}
                onChange={(value) => {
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
                accessibilityLabel="排除语言"
                testID="selection-excluded-language"
              />
            </View>
          </View>
          <Separator />
          <View class="flex-row items-center justify-between">
            <Text class="text-sm text-foreground">最小字符长度</Text>
            <Slider
              testID="selection-min-length"
              accessibilityLabel="最小字符长度"
              value={length()}
              min={0}
              max={maxSelectionMinLength}
              step={1}
              disabled={disabled()}
              class="w-70"
              onValueChange={(value) => {
                if (typeof value === 'number') draftLength.set(value);
              }}
              onValueCommit={(value) => void saveLength(value)}
            >
              <SliderValue />
            </Slider>
          </View>
          <Separator />
          <View class="flex-row items-center justify-between">
            <Text class="text-sm text-foreground">仅点击图标触发</Text>
            <Switch
              testID="selection-click-only"
              size="sm"
              accessibilityLabel="仅点击图标触发"
              checked={props.settings.selectionClickOnly}
              disabled={disabled()}
              onCheckedChange={(checked) =>
                void props.save({ selectionClickOnly: checked })
              }
            />
          </View>
          <Separator />
          <View class="flex-row items-center justify-between">
            <Text class="text-sm text-foreground">
              快捷键唤起时带入划词内容
            </Text>
            <Switch
              testID="selection-shortcut-prefill"
              size="sm"
              accessibilityLabel="快捷键唤起时带入划词内容"
              checked={props.settings.selectionShortcutPrefill}
              disabled={!props.ready}
              onCheckedChange={(checked) =>
                void props.save({ selectionShortcutPrefill: checked })
              }
            />
          </View>
        </CardContent>
      </Card>
    </View>
  );
}
