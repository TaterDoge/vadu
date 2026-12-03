import { Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

import { accessibilitySupported } from '../../../../feature/permissions/accessibility';
import { Settings } from '../../../../feature/settings';
import {
  defaultGeneral,
  type GeneralSettings,
  translatePositions,
} from '../../../../feature/settings/general/config';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { permissionGuide } from '../../open';
import { PermissionsPanel } from './PermissionsPanel';
import { SelectionSettings } from './SelectionSettings';

export function GeneralPage() {
  const { ready, error, load, run } = useSettingsPage();
  const preferences = () => Settings.current()?.general ?? defaultGeneral;
  load(Settings.read);

  function save(translatePosition: GeneralSettings['translatePosition']) {
    void run(() => Settings.setGeneral({ translatePosition }));
  }

  return (
    <View testID="settings-general-page" class="gap-6">
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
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
                  onChange={() => save(option().value)}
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
      <If when={accessibilitySupported}>
        <SelectionSettings
          settings={preferences()}
          ready={ready()}
          save={(patch) => run(() => Settings.setGeneral(patch))}
        />
      </If>
      <If when={accessibilitySupported && !permissionGuide()}>
        <View role="group" accessibilityLabel="权限" class="gap-3">
          <Text
            role="header"
            accessibilityLevel={2}
            class="text-sm font-semibold text-foreground"
          >
            权限
          </Text>
          <PermissionsPanel />
        </View>
      </If>
    </View>
  );
}
