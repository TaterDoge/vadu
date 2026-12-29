import { appInfo, cleanup, effect, signal, Text, View } from 'nsh';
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
import { toneColor, toneTint } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import { selectionListenerReady } from '../../../../feature/permissions/accessibility';
import { appStorage } from '../../../../feature/storage';
import type { PermissionDefinition } from './permission-definitions';

type Status = 'checking' | 'granted' | 'denied' | 'checkFailed';

const waitCheckInterval = 1_000;
const waitTimeout = 30_000;
// 系统分别向开发宿主和安装版授权。
const requestPrefix = appInfo().development
  ? 'vadu.devPermissionRequested'
  : 'vadu.permissionRequested';
const promptDelay = 1_000;
const requestedPermissions = new Set<PermissionDefinition['id']>();

export function PermissionPanel(props: { permission: PermissionDefinition }) {
  const checkIcon = KubaiIcon.interaction();
  const permission = props.permission;
  const requestKey = `${requestPrefix}.${permission.id}`;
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
      else if (pending() === 'request') {
        // 系统提示或其他窗口接管焦点后，取消自动跳转。
        revision++;
        pending.set(null);
      }
    }),
  );
  effect(() => {
    if (permission.id === 'accessibility') selectionListenerReady();
    void check(revision);
  });

  async function requestOrOpenSettings() {
    if (pending() || status() === 'granted') return;
    const current = ++revision;
    linkFailed.set(false);
    requestFailed.set(false);

    pending.set('request');
    const requested =
      requestedPermissions.has(permission.id) ||
      (await appStorage.getItem(requestKey).catch(() => null)) === '1';
    if (current !== revision) return;
    if (!requested) {
      requestedPermissions.add(permission.id);
      try {
        const result = permission.request();
        void appStorage.setItem(requestKey, '1').catch(() => {});
        const granted = await result;
        if (current !== revision) return;
        if (granted) {
          status.set('granted');
          pending.set(null);
          return;
        }
        // macOS 可能异步显示提示。旧安装没有请求记录且系统不再弹窗时，同一次点击继续打开设置。
        timeout = setTimeout(() => void openIfNeeded(current), promptDelay);
        return;
      } catch {
        if (current !== revision) return;
        requestFailed.set(true);
      }
    }
    await openIfNeeded(current);
  }

  async function openIfNeeded(current: number) {
    if (current !== revision) return;
    await check(current);
    if (current !== revision) return;
    if (status() === 'granted') {
      pending.set(null);
      return;
    }
    pending.set('settings');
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
    if (
      permission.id === 'accessibility' &&
      status() === 'granted' &&
      selectionListenerReady() === false
    ) {
      return '划词监听暂不可用，正在自动重试。';
    }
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
              {...checkIcon.events}
              class="flex-row items-center gap-1 rounded-md px-1.5 py-0.5"
              style={{ backgroundColor: toneTint('success') }}
            >
              <KubaiIcon
                name="circle-check"
                size={12}
                primary={toneColor('success')}
                interaction={checkIcon}
              />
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
