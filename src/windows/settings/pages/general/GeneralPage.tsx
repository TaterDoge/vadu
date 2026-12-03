import { cleanup, signal, Text, View } from 'nsh';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Radio, RadioGroup } from '@/components/ui/radio-group';

import { accessibilitySupported } from '../../../../feature/permissions/accessibility';
import { Settings, SettingsError } from '../../../../feature/settings';
import {
  defaultGeneral,
  type GeneralSettings,
  translatePositions,
} from '../../../../feature/settings/general/config';
import { permissionGuide } from '../../open';
import { PermissionsPanel } from './PermissionsPanel';

export function GeneralPage() {
  const ready = signal(false);
  const error = signal('');
  let mounted = true;
  const preferences = () => Settings.current()?.general ?? defaultGeneral;
  cleanup(() => {
    mounted = false;
  });

  function report(cause: unknown) {
    if (mounted)
      error.set(
        cause instanceof SettingsError
          ? cause.message
          : '无法访问配置，请稍后重试。',
      );
  }
  void Settings.read().then(() => {
    if (mounted) ready.set(true);
  }, report);

  async function save(translatePosition: GeneralSettings['translatePosition']) {
    try {
      await Settings.setGeneral({ translatePosition });
      if (mounted) error.set('');
    } catch (cause) {
      report(cause);
    }
  }

  return (
    <View testID="settings-general-page" class="gap-6">
      <If when={error()}>
        <Alert variant="destructive">
          <AlertTitle>{error()}</AlertTitle>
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
                <Radio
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
                </Radio>
              )}
            </Each>
          </RadioGroup>
          <Text class="text-xs leading-5 text-muted-foreground">
            首次打开和从隐藏状态恢复时定位。鼠标模式将窗口左上角放在指针处，并让窗口留在屏幕内。
          </Text>
        </If>
      </View>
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
