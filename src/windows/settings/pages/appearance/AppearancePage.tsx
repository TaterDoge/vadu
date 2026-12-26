import { Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  RadioGroup,
  RadioGroupItem,
  RadioRing,
} from '@/components/ui/radio-group';
import { rounded, shape } from '@/lib/ui/theme';

import { Settings } from '../../../../feature/settings';
import {
  accents,
  appearances,
  type AppearanceSettings,
  themeStyles,
} from '../../../../feature/settings/appearance/config';
import {
  accentSwatch,
  themePreferences,
} from '../../../../feature/settings/appearance/theme';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { ThemePreview } from './ThemePreview';

export function AppearancePage() {
  const { ready, error, run } = useSettingsPage();

  function save(patch: Partial<AppearanceSettings>) {
    void run(() => Settings.setAppearance(patch));
  }

  return (
    <View testID="settings-appearance-page" class="gap-6">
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
          class="gap-3"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          }}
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
                accessibilityDescription={option().description}
                style={{
                  ...rounded(shape.container),
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: 0,
                  padding: 0,
                  paddingTop: 0,
                  overflow: 'hidden',
                }}
              >
                <ThemePreview preset={option().value} />
                <View class="gap-1.5 border-t border-border p-3">
                  <View class="flex-row items-center gap-1.5">
                    <View class="flex-1 flex-row flex-wrap items-center gap-1.5">
                      <Text class="text-sm font-semibold text-foreground">
                        {option().label}
                      </Text>
                      <Text class="rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                        {option().variant}
                      </Text>
                    </View>
                    <RadioRing
                      on={themePreferences().style === option().value}
                    />
                  </View>
                  <Text class="text-xs text-muted-foreground">
                    {option().description}
                  </Text>
                </View>
              </RadioGroupItem>
            )}
          </Each>
        </RadioGroup>
      </View>
    </View>
  );
}
