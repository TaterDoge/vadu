import { cleanup, signal, Text, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';

import { dockBusy, dockFailed, dockSupported } from '../../../../app/dock';
import {
  launchAtLoginSupported,
  readLaunchAtLogin,
  setLaunchAtLogin,
} from '../../../../feature/launch-at-login';

const pendingMessage =
  '已提交登录项注册，需在「系统设置 > 通用 > 登录项」中允许后才生效。';
const failedMessage = '无法修改登录项，请稍后重试。';

export function ApplicationSettings(props: {
  ready: boolean;
  showDockIcon: boolean;
  onShowDockIconChange: (visible: boolean) => void;
}) {
  const enabled = signal(false);
  const pending = signal(false);
  const busy = signal(launchAtLoginSupported);
  const error = signal('');
  let mounted = true;

  cleanup(() => {
    mounted = false;
  });

  async function read(refresh = false) {
    try {
      const actual = await readLaunchAtLogin();
      if (!mounted) return;
      if (refresh) error.set('');
      enabled.set(actual);
      if (actual) pending.set(false);
    } catch {
      if (mounted && refresh) error.set(failedMessage);
    } finally {
      if (mounted) busy.set(false);
    }
  }

  if (launchAtLoginSupported) {
    void read();
    // 设置窗口重新显示时重新读取，用户可能刚在系统设置里改过登录项。
    cleanup(
      currentWindow().on('focusChange', ({ focused }) => {
        if (focused && !busy()) void read(true);
      }),
    );
  }

  async function toggle(next: boolean) {
    if (busy()) return;
    busy.set(true);
    pending.set(false);
    error.set('');
    try {
      await setLaunchAtLogin(next);
      const actual = await readLaunchAtLogin();
      if (!mounted) return;
      enabled.set(actual);
      // macOS 需在系统设置中批准，期间系统仍报告未启用。
      pending.set(next && !actual);
    } catch {
      if (!mounted) return;
      error.set(failedMessage);
      try {
        const actual = await readLaunchAtLogin();
        if (mounted) enabled.set(actual);
      } catch {
        // 读回失败时保留原值，错误已经提示。
      }
    } finally {
      if (mounted) busy.set(false);
    }
  }

  return (
    <View role="group" accessibilityLabel="应用" class="gap-3">
      <Text
        role="header"
        accessibilityLevel={2}
        class="text-sm font-semibold text-foreground"
      >
        应用
      </Text>
      <Card>
        <CardContent class="gap-2">
          <View class="flex-row items-center justify-between">
            <Text class="text-sm text-foreground">登录时启动</Text>
            <Switch
              testID="launch-at-login"
              size="sm"
              accessibilityLabel="登录时启动"
              checked={enabled() || pending()}
              disabled={busy() || !launchAtLoginSupported}
              invalid={!!error()}
              onCheckedChange={(checked) => void toggle(checked)}
            />
          </View>
          <If when={pending() || error()}>
            <Text
              testID="launch-at-login-hint"
              class={
                error()
                  ? 'text-xs leading-5 text-destructive'
                  : 'text-xs leading-5 text-muted-foreground'
              }
            >
              {error() || pendingMessage}
            </Text>
          </If>
          <If when={dockSupported}>
            <Separator />
            <View class="flex-row items-center justify-between">
              <Text class="text-sm text-foreground">显示程序坞图标</Text>
              <Switch
                testID="show-dock-icon"
                size="sm"
                accessibilityLabel="显示程序坞图标"
                checked={props.showDockIcon}
                disabled={!props.ready || dockBusy()}
                invalid={dockFailed()}
                onCheckedChange={props.onShowDockIconChange}
              />
            </View>
            <If when={dockFailed()}>
              <Text class="text-xs leading-5 text-destructive">
                无法更新程序坞图标，请重试。
              </Text>
            </If>
          </If>
        </CardContent>
      </Card>
    </View>
  );
}
