import { Check } from 'lucide';
import { Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { buttonLabel, buttonLook } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { toast } from '@/components/ui/toast';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import { Settings } from '../../../../feature/settings';
import {
  accents,
  appearances,
  type AppearanceSettings,
  themeStyles,
  toastPositions,
} from '../../../../feature/settings/appearance/config';
import {
  accentSwatch,
  themePreferences,
} from '../../../../feature/settings/appearance/theme';
import { useSettingsPage } from '../../hooks/use-settings-page';

export function AppearancePage() {
  const { ready, error, run } = useSettingsPage();

  function save(patch: Partial<AppearanceSettings>) {
    void run(() => Settings.setAppearance(patch));
  }

  return (
    <View testID="settings-appearance-page" class="gap-6">
      <Text class="text-xs leading-5 text-muted-foreground">
        主题应用于所有窗口，通知位置仅用于设置窗口。
      </Text>
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
      <View role="group" accessibilityLabel="显示模式" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          显示模式
        </Text>
        <RadioGroup
          value={themePreferences().mode}
          onValueChange={(value) => {
            const option = appearances.find((item) => item.value === value);
            if (option) save({ mode: option.value });
          }}
          class="flex-row flex-wrap gap-2"
        >
          <Each of={appearances}>
            {(option) => (
              <RadioGroupItem
                testID={'appearance-' + option().value}
                accessibilityLabel={option().label}
                disabled={!ready()}
                value={option().value}
                variant="tile"
                indicator={false}
                style={{ minWidth: 96, flex: 1 }}
              >
                {option().label}
              </RadioGroupItem>
            )}
          </Each>
        </RadioGroup>
      </View>
      <View role="group" accessibilityLabel="主题色" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          主题色
        </Text>
        <RadioGroup
          value={themePreferences().accent}
          onValueChange={(value) => {
            const option = accents.find((item) => item.value === value);
            if (option) save({ accent: option.value });
          }}
          class="flex-row flex-wrap gap-2"
        >
          <Each of={accents}>
            {(option) => (
              <RadioGroupItem
                testID={'accent-' + option().value}
                accessibilityLabel={option().label}
                disabled={!ready()}
                value={option().value}
                variant="tile"
                indicator={false}
                style={{ minWidth: 80, flex: 1, justifyContent: 'flex-start' }}
              >
                <View
                  testID={'accent-swatch-' + option().value}
                  class="h-4 w-4 shrink-0 rounded-full"
                  style={{
                    backgroundColor: accentSwatch(
                      option().value,
                      themePreferences().style,
                    ),
                  }}
                />
                <Text class="text-sm text-foreground">{option().label}</Text>
              </RadioGroupItem>
            )}
          </Each>
        </RadioGroup>
      </View>
      <View role="group" accessibilityLabel="界面风格" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          界面风格
        </Text>
        <RadioGroup
          value={themePreferences().style}
          onValueChange={(value) => {
            const option = themeStyles.find((item) => item.value === value);
            if (option) save({ style: option.value });
          }}
          class="flex-row flex-wrap gap-2"
        >
          <Each of={themeStyles}>
            {(option) => (
              <RadioGroupItem
                testID={'style-' + option().value}
                accessibilityLabel={option().label}
                disabled={!ready()}
                value={option().value}
                variant="tile"
                indicator={false}
                style={{ minWidth: 128, flexBasis: '30%', flexGrow: 1 }}
              >
                {option().label}
              </RadioGroupItem>
            )}
          </Each>
        </RadioGroup>
      </View>
      <View class="flex-row items-center justify-between gap-3">
        <View class="flex-1 gap-1">
          <Text class="text-sm font-semibold text-foreground">通知位置</Text>
          <Text class="text-xs text-muted-foreground">
            {'显示在配置页' +
              toastPositions.find(
                (item) => item.value === themePreferences().toastPosition,
              )!.label}
          </Text>
        </View>
        <RadioGroup
          accessibilityLabel="通知位置"
          value={themePreferences().toastPosition}
          onValueChange={async (value) => {
            const option = toastPositions.find((item) => item.value === value);
            if (!option) return;
            if (
              await run(() =>
                Settings.setAppearance({ toastPosition: option.value }),
              )
            ) {
              toast.success('通知将显示在这里', {
                id: 'position-preview',
                testID: 'position-preview',
                duration: 1800,
              });
            }
          }}
          class="flex-row flex-wrap rounded-xl border border-border bg-muted"
          style={{ width: 134, padding: 6, columnGap: 6, rowGap: 24 }}
        >
          <Each of={toastPositions}>
            {(option) => (
              <RadioGroupItem
                testID={'toast-' + option().value}
                accessibilityLabel={option().label}
                disabled={!ready()}
                value={option().value}
                indicator={false}
                style={{
                  width: 36,
                  height: 20,
                  borderRadius: 10,
                  justifyContent: 'center',
                  alignItems: 'center',
                  backgroundColor:
                    themePreferences().toastPosition === option().value
                      ? colors.primary
                      : colors.border,
                }}
              >
                <If when={themePreferences().toastPosition === option().value}>
                  <Icon
                    icon={Check}
                    size={14}
                    tint={colors.primaryForeground}
                  />
                </If>
              </RadioGroupItem>
            )}
          </Each>
        </RadioGroup>
      </View>
      <Card>
        <CardHeader>
          <CardTitle testID="theme-preview-title" style={{ fontSize: 20 }}>
            Aa 0123456789 · 你好
          </CardTitle>
          <CardDescription>控件与快捷键预览</CardDescription>
        </CardHeader>
        <CardContent
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <View
            class={buttonLook('default').class}
            style={buttonLook('default').style}
          >
            <Text
              testID="theme-preview-primary"
              style={[buttonLabel(), { fontSize: 14 }]}
            >
              强调色预览
            </Text>
          </View>
          <KbdGroup
            accessible
            accessibilityLabel="快捷键符号预览 Command Option Control Shift K"
          >
            <Kbd>⌘</Kbd>
            <Kbd>⌥</Kbd>
            <Kbd>⌃</Kbd>
            <Kbd>⇧</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </CardContent>
      </Card>
    </View>
  );
}
