import { cleanup, signal, Text, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import type { PermissionDefinition } from './permission-definitions';

type Status =
  | 'checking'
  | 'granted'
  | 'denied'
  | 'requesting'
  | 'requested'
  | 'checkFailed'
  | 'requestFailed';

type FinishPosition = 'center' | 'pointer';

export function PermissionPanel(props: {
  permission: PermissionDefinition;
  onFinish?: (position?: FinishPosition) => void;
}) {
  const { permission } = props;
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
        ? permission.request()
        : permission.check());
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
      opened = await permission.openSettings();
    } catch {
      // 无法打开深链时，保留手动前往的路径。
    }
    if (current === revision) linkFailed.set(!opened);
  }

  const hint = () => {
    if (linkFailed()) {
      return `无法打开系统设置，请手动前往“隐私与安全性 → ${permission.settingsLocation}”。`;
    }
    switch (status()) {
      case 'requested':
        return '已请求系统授权。若没有看到提示，请打开系统设置手动开启；授权后可能需要重启应用。';
      case 'checkFailed':
        return `无法检测${permission.title}权限，请重新检测。`;
      case 'requestFailed':
        return `无法请求${permission.title}权限，请重试或打开系统设置。`;
      default:
        return '';
    }
  };

  const statusLabel = () => {
    switch (status()) {
      case 'checking':
        return '正在检测';
      case 'granted':
        return '已授权';
      case 'denied':
      case 'requested':
        return '未授权';
      case 'requesting':
        return '正在请求';
      case 'checkFailed':
        return '检测失败';
      case 'requestFailed':
        return '请求失败';
    }
  };

  return (
    <Card
      testID={`permission-${permission.id}`}
      accessibilityLabel={`${permission.title}权限`}
    >
      <CardHeader>
        <CardTitle>{permission.title}</CardTitle>
      </CardHeader>
      <CardContent class="gap-3">
        <View class="flex-row items-center justify-between gap-3">
          <Text class="flex-1 text-sm text-muted-foreground">
            {permission.description}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            class="text-sm text-foreground"
          >
            {statusLabel()}
          </Text>
        </View>
        <If when={hint()}>
          <Text class="text-xs leading-5 text-muted-foreground">{hint()}</Text>
        </If>
        <View class="flex-row flex-wrap gap-2">
          <If when={status() !== 'granted'}>
            <Button
              testID={`request-${permission.id}`}
              size="sm"
              busy={status() === 'requesting'}
              onPress={() => void update(true)}
            >
              请求授权
            </Button>
            <Button
              testID={`open-${permission.id}-settings`}
              size="sm"
              variant="outline"
              onPress={() => void openSystemSettings()}
            >
              打开系统设置
            </Button>
          </If>
          <Button
            testID={`recheck-${permission.id}`}
            size="sm"
            variant="outline"
            busy={status() === 'checking'}
            onPress={() => void update(false)}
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
