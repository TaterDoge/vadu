import { cleanup, signal, Text, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';
import { Pointer } from 'vadu-pointer';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { openAccessibilitySettings } from '../../../../feature/permissions/accessibility';

const statusMeta = {
  checking: { label: '正在检测', hint: '' },
  granted: { label: '已授权', hint: '' },
  denied: { label: '未授权', hint: '' },
  requesting: { label: '正在请求', hint: '' },
  requested: {
    label: '未授权',
    hint: '已请求系统授权。若没有看到提示，请打开系统设置手动开启；授权后可能需要重启应用。',
  },
  checkFailed: {
    label: '检测失败',
    hint: '无法检测辅助功能权限，请重新检测。',
  },
  requestFailed: {
    label: '请求失败',
    hint: '无法请求辅助功能权限，请重试或打开系统设置。',
  },
} as const;

type Status = keyof typeof statusMeta;

/** 通用页和从翻译快捷键打开的引导使用同一份状态与操作。 */
export function PermissionsPanel(props: {
  onFinish?: (position?: 'center' | 'pointer') => void;
}) {
  const status = signal<Status>('checking');
  const linkFailed = signal(false);
  let revision = 0;
  cleanup(() => ++revision);

  async function update(request: boolean) {
    const current = ++revision;
    linkFailed.set(false);
    status.set(request ? 'requesting' : 'checking');
    let result: Status;
    try {
      const granted = await (request
        ? Pointer.requestAccessibility()
        : Pointer.accessibilityGranted());
      result = granted ? 'granted' : request ? 'requested' : 'denied';
    } catch {
      result = request ? 'requestFailed' : 'checkFailed';
    }
    // 从系统设置回来发起的新检测优先于迟到的请求结果。
    if (current === revision) status.set(result);
  }

  cleanup(
    currentWindow().on('focusChange', ({ focused }) => {
      if (focused) void update(false);
    }),
  );
  void update(false);

  async function openSystemSettings() {
    const current = revision;
    let opened = false;
    try {
      opened = (await openAccessibilitySettings()).opened;
    } catch {
      // 无法打开深链时，保留手动前往的路径。
    }
    if (current === revision) linkFailed.set(!opened);
  }

  const hint = () =>
    linkFailed()
      ? '无法打开系统设置，请手动前往“隐私与安全性 → 辅助功能”。'
      : statusMeta[status()].hint;

  return (
    <Card testID="settings-permissions-card">
      <CardHeader>
        <CardTitle>辅助功能</CardTitle>
      </CardHeader>
      <CardContent class="gap-3">
        <View class="flex-row items-center justify-between gap-3">
          <Text class="text-sm text-muted-foreground">
            用于划词翻译和在鼠标位置打开翻译窗口
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            class="text-sm text-foreground"
          >
            {statusMeta[status()].label}
          </Text>
        </View>
        <If when={hint()}>
          <Text class="text-xs text-muted-foreground">{hint()}</Text>
        </If>
        <View class="flex-row flex-wrap gap-2">
          <If when={status() !== 'granted'}>
            <Button
              testID="request-accessibility"
              size="sm"
              busy={status() === 'requesting'}
              onPress={() => update(true)}
            >
              请求授权
            </Button>
            <Button
              testID="open-accessibility-settings"
              size="sm"
              variant="outline"
              onPress={openSystemSettings}
            >
              打开系统设置
            </Button>
          </If>
          <Button
            testID="recheck-accessibility"
            size="sm"
            variant="ghost"
            onPress={() => update(false)}
          >
            重新检测
          </Button>
        </View>
        <If when={!!props.onFinish}>
          <View class="flex-row flex-wrap gap-2">
            <If when={status() === 'granted'}>
              <Button
                testID="continue-translation"
                onPress={() => props.onFinish?.('pointer')}
              >
                继续翻译
              </Button>
            </If>
            <Button
              testID="center-this-time"
              variant="outline"
              onPress={() => props.onFinish?.('center')}
            >
              暂用居中
            </Button>
            <Button
              testID="cancel-permission-guide"
              variant="ghost"
              onPress={() => props.onFinish?.()}
            >
              取消
            </Button>
          </View>
        </If>
      </CardContent>
    </Card>
  );
}
