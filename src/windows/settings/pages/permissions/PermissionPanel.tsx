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

export function PermissionPanel(props: { permission: PermissionDefinition }) {
  const permission = props.permission;
  const status = signal<Status>('checking');
  const waiting = signal(false);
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

  async function check(quiet: boolean) {
    const current = ++revision;
    if (!quiet) status.set('checking');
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
    if (current !== revision || !waiting()) return;
    let granted = false;
    try {
      granted = await permission.check();
    } catch {
      // 等待期间检测失败不打断，继续等到返回或超时。
      return;
    }
    if (current !== revision || !waiting() || !granted) return;
    stopWaiting();
    waiting.set(false);
    requestFailed.set(false);
    linkFailed.set(false);
    status.set('granted');
  }

  function startWaiting(current: number) {
    stopWaiting();
    waiting.set(true);
    poll = setInterval(() => {
      void checkWhileWaiting(current);
    }, waitCheckInterval);
    timeout = setTimeout(() => {
      if (current !== revision) return;
      stopWaiting();
      waiting.set(false);
    }, waitTimeout);
  }

  function recheckAfterReturn() {
    stopWaiting();
    waiting.set(false);
    void check(true);
  }

  cleanup(
    currentWindow().on('focusChange', ({ focused }) => {
      if (focused) recheckAfterReturn();
    }),
  );
  void check(false);

  async function openSystemSettings() {
    if (waiting()) return;
    const current = ++revision;
    stopWaiting();
    linkFailed.set(false);
    requestFailed.set(false);
    waiting.set(true);

    let granted = false;
    let requestFailedNow = false;
    try {
      granted = await permission.request();
    } catch {
      requestFailedNow = true;
    }
    if (current !== revision) return;

    let checkFailedNow = false;
    if (!granted) {
      try {
        granted = await permission.check();
      } catch {
        checkFailedNow = true;
      }
      if (current !== revision) return;
    }

    if (granted) {
      waiting.set(false);
      status.set('granted');
      return;
    }

    requestFailed.set(requestFailedNow);
    if (checkFailedNow) status.set('checkFailed');

    let opened = false;
    try {
      opened = await permission.openSettings();
    } catch {
      // 无法打开深链时，保留手动前往的路径。
    }
    if (current !== revision) return;
    linkFailed.set(!opened);
    if (!opened) {
      waiting.set(false);
      return;
    }
    if (!checkFailedNow) status.set('denied');
    startWaiting(current);
  }

  const hint = () => {
    if (linkFailed()) {
      return `无法打开系统设置，请手动前往“隐私与安全性 → ${permission.title}”。`;
    }
    if (requestFailed()) {
      return `无法请求${permission.title}权限，请在系统设置中手动开启。`;
    }
    if (status() === 'checkFailed') {
      return `无法检测${permission.title}权限，请在系统设置中确认授权状态。`;
    }
    if (waiting()) {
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
                pending={waiting()}
                onPress={() => void openSystemSettings()}
              >
                {waiting() ? '等待授权' : '前往设置'}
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
          <Text class="text-xs leading-5 text-muted-foreground">{hint()}</Text>
        </CardContent>
      </If>
    </Card>
  );
}
