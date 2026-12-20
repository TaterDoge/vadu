import { cleanup, signal, Text, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { CircleCheck, Icon } from '@/lib/ui/icons';
import { toneColor, toneTint } from '@/lib/ui/theme';

import type { PermissionDefinition } from './permission-definitions';

type Status = 'checking' | 'granted' | 'denied' | 'checkFailed';

const waitCheckInterval = 1_000;
const waitTimeout = 30_000;
// 系统提示可能异步出现，返回值只表示授权状态。引导和设置页共用本次运行的请求记录。
const requestedPermissions = new Set<PermissionDefinition['id']>();

export function PermissionPanel(props: { permission: PermissionDefinition }) {
  const permission = props.permission;
  const status = signal<Status>('checking');
  const pending = signal<'request' | 'settings' | null>(null);
  const requestFailed = signal(false);
  const linkFailed = signal(false);
  let revision = 0;
  let poll: ReturnType<typeof setInterval> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function stopWaiting() {
    clearInterval(poll);
    clearTimeout(timeout);
    poll = undefined;
    timeout = undefined;
  }

  cleanup(() => {
    revision++;
    stopWaiting();
  });

  async function check(current: number) {
    let result: Status;
    try {
      result = (await permission.check()) ? 'granted' : 'denied';
    } catch {
      result = 'checkFailed';
    }
    if (current !== revision) return;
    status.set(result);
    if (result === 'granted') {
      requestFailed.set(false);
      linkFailed.set(false);
    }
  }

  async function checkWhileWaiting(current: number) {
    if (current !== revision || pending() !== 'settings') return;
    let granted = false;
    try {
      granted = await permission.check();
    } catch {
      // 等待期间检测失败不打断，继续等到返回或超时。
      return;
    }
    if (current !== revision || pending() !== 'settings' || !granted) return;
    stopWaiting();
    pending.set(null);
    requestFailed.set(false);
    linkFailed.set(false);
    status.set('granted');
  }

  function startWaiting(current: number) {
    stopWaiting();
    poll = setInterval(() => {
      void checkWhileWaiting(current);
    }, waitCheckInterval);
    timeout = setTimeout(() => {
      if (current !== revision) return;
      stopWaiting();
      pending.set(null);
    }, waitTimeout);
  }

  function recheckAfterReturn() {
    stopWaiting();
    pending.set(null);
    void check(++revision);
  }

  cleanup(
    currentWindow().on('focusChange', ({ focused }) => {
      if (focused) recheckAfterReturn();
    }),
  );
  void check(revision);

  async function requestOrOpenSettings() {
    if (pending() || status() === 'granted') return;
    const current = ++revision;
    linkFailed.set(false);
    requestFailed.set(false);

    const firstRequest = !requestedPermissions.has(permission.id);
    pending.set(firstRequest ? 'request' : 'settings');
    let granted = false;
    if (firstRequest) {
      requestedPermissions.add(permission.id);
      try {
        granted = await permission.request();
      } catch {
        if (current !== revision) return;
        requestFailed.set(true);
        pending.set('settings');
      }
      if (current !== revision) return;
    }

    if (granted) status.set('granted');
    else await check(current);
    if (current !== revision) return;
    if (status() === 'granted' || pending() === 'request') {
      pending.set(null);
      return;
    }

    let opened = false;
    try {
      opened = await permission.openSettings();
    } catch {
      // 无法打开深链时，保留手动前往的路径。
    }
    if (current !== revision) return;
    linkFailed.set(!opened);
    if (!opened) {
      pending.set(null);
      return;
    }
    startWaiting(current);
  }

  const hint = () => {
    if (linkFailed()) {
      return `无法打开系统设置，请手动前往“隐私与安全性 → ${permission.settingsTitle}”。`;
    }
    if (requestFailed()) {
      return `无法请求${permission.title}权限，请在系统设置中手动开启。`;
    }
    if (status() === 'checkFailed') {
      return `无法检测${permission.title}权限，请在系统设置中确认授权状态。`;
    }
    if (pending() === 'settings') {
      return '请在系统设置中开启权限，返回后会自动检测。';
    }
    if (
      !pending() &&
      status() === 'denied' &&
      requestedPermissions.has(permission.id)
    ) {
      return '已请求授权。再次点击「前往设置」可直接打开系统设置。';
    }
    return '';
  };

  return (
    <Card
      testID={`permission-${permission.id}`}
      accessibilityLabel={`${permission.title}权限`}
    >
      <CardHeader>
        <CardTitle>{permission.title}</CardTitle>
        <CardDescription>{permission.description}</CardDescription>
        <CardAction style={{ alignSelf: 'center' }}>
          <If
            when={status() === 'granted'}
            else={
              <Button
                testID={`open-${permission.id}-settings`}
                size="sm"
                pending={pending() !== null}
                onPress={() => void requestOrOpenSettings()}
              >
                {pending() === 'settings' ? '等待授权' : '前往设置'}
              </Button>
            }
          >
            <View
              class="flex-row items-center gap-1 rounded-md px-1.5 py-0.5"
              style={{ backgroundColor: toneTint('success') }}
            >
              <Icon icon={CircleCheck} size={12} tint={toneColor('success')} />
              <Text
                accessibilityLiveRegion="polite"
                class="text-xs leading-4 font-medium"
                style={{ color: toneColor('success') }}
              >
                已授权
              </Text>
            </View>
          </If>
        </CardAction>
      </CardHeader>
      <If when={hint()}>
        <CardContent>
          <Text
            accessibilityLiveRegion="polite"
            class="text-xs leading-5 text-muted-foreground"
          >
            {hint()}
          </Text>
        </CardContent>
      </If>
    </Card>
  );
}
