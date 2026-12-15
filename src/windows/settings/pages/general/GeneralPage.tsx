import { Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';

import { LanguagePicker } from '../../../../components/LanguagePicker';
import { isLanguage, languages } from '../../../../feature/language/catalog';
import { accessibilitySupported } from '../../../../feature/permissions/accessibility';
import { Settings } from '../../../../feature/settings';
import {
  defaultGeneral,
  type GeneralSettings,
  type OcrEngine,
  ocrEngines,
  translatePositions,
  visionOcrSupported,
} from '../../../../feature/settings/general/config';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { LaunchAtLoginSettings } from './LaunchAtLoginSettings';
import { SelectionSettings } from './SelectionSettings';

const languageOptions = languages.map(({ value, title }) => ({
  value,
  title,
}));

export function GeneralPage() {
  const { ready, error, run } = useSettingsPage();
  const preferences = () => Settings.current()?.general ?? defaultGeneral;

  function save(translatePosition: GeneralSettings['translatePosition']) {
    void run(() => Settings.setGeneral({ translatePosition }));
  }

  function saveOcrEngine(ocrEngine: OcrEngine) {
    void run(() => Settings.setGeneral({ ocrEngine }));
  }

  function saveLanguage(
    field: 'defaultTargetLanguage' | 'secondTargetLanguage',
    value: string | null,
  ) {
    if (value === null || !isLanguage(value)) return;
    void run(() => Settings.setGeneral({ [field]: value }));
  }

  return (
    <View testID="settings-general-page" class="gap-6">
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
      <LaunchAtLoginSettings />
      <View role="group" accessibilityLabel="OCR 识别引擎" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          OCR 识别引擎
        </Text>
        <RadioGroup class="flex-row flex-wrap gap-2">
          <Each of={ocrEngines}>
            {(option) => (
              <RadioGroupItem
                testID={'ocr-engine-' + option().value}
                accessibilityLabel={option().title}
                disabled={
                  !ready() ||
                  (option().value === 'vision' && !visionOcrSupported)
                }
                checked={preferences().ocrEngine === option().value}
                onCheckedChange={() => saveOcrEngine(option().value)}
                variant="tile"
                indicator={false}
                style={{ minWidth: 112, flex: 1 }}
              >
                {option().title}
              </RadioGroupItem>
            )}
          </Each>
        </RadioGroup>
        <Text class="text-xs leading-5 text-muted-foreground">
          {preferences().ocrEngine === 'vision'
            ? '使用 macOS Vision 系统框架离线识别，无需下载模型。'
            : '使用 PP-OCRv6 Tiny 本地模型，首次使用需要联网下载。'}
          {!visionOcrSupported && ' macOS Vision 仅在 macOS 可用。'}
        </Text>
      </View>
      <View role="group" accessibilityLabel="翻译窗口位置" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          翻译窗口位置
        </Text>
        <If
          when={accessibilitySupported}
          else={
            <Text class="text-xs leading-5 text-muted-foreground">
              当前平台暂只支持屏幕居中显示。
            </Text>
          }
        >
          <RadioGroup class="flex-row flex-wrap gap-2">
            <Each of={translatePositions}>
              {(option) => (
                <RadioGroupItem
                  testID={'translate-position-' + option().value}
                  accessibilityLabel={option().label}
                  disabled={!ready()}
                  checked={preferences().translatePosition === option().value}
                  onCheckedChange={() => save(option().value)}
                  variant="tile"
                  indicator={false}
                  style={{ minWidth: 112, flex: 1 }}
                >
                  {option().label}
                </RadioGroupItem>
              )}
            </Each>
          </RadioGroup>
          <Text class="text-xs leading-5 text-muted-foreground">
            首次打开和从隐藏状态恢复时定位。鼠标模式将窗口左上角放在指针处，并让窗口留在屏幕内。
          </Text>
        </If>
      </View>
      <View role="group" accessibilityLabel="翻译目标语言" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          翻译目标语言
        </Text>
        <Card>
          <CardContent class="gap-2">
            <View class="flex-row items-center justify-between">
              <Text class="text-sm text-foreground">默认目标语言</Text>
              <View style={{ width: 200 }}>
                <LanguagePicker
                  items={languageOptions}
                  value={preferences().defaultTargetLanguage}
                  disabled={!ready()}
                  onChange={(value) =>
                    saveLanguage('defaultTargetLanguage', value)
                  }
                  accessibilityLabel="默认目标语言"
                  testID="default-target-language"
                />
              </View>
            </View>
            <Separator />
            <View class="flex-row items-center justify-between">
              <Text class="text-sm text-foreground">第二目标语言</Text>
              <View style={{ width: 200 }}>
                <LanguagePicker
                  items={languageOptions}
                  value={preferences().secondTargetLanguage}
                  disabled={!ready()}
                  onChange={(value) =>
                    saveLanguage('secondTargetLanguage', value)
                  }
                  accessibilityLabel="第二目标语言"
                  testID="second-target-language"
                />
              </View>
            </View>
          </CardContent>
        </Card>
      </View>
      <If when={accessibilitySupported}>
        <SelectionSettings
          settings={preferences()}
          ready={ready()}
          save={(patch) => run(() => Settings.setGeneral(patch))}
        />
      </If>
    </View>
  );
}
