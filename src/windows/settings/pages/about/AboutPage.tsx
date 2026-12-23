import { appInfo, openUrl, signal, Text, View } from 'nsh';
import { shellInfo } from 'nsh/updater';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { checkManually } from '../../../../app/updater';
import { Settings } from '../../../../feature/settings';
import {
  intervals,
  type UpdatePreferences,
} from '../../../../feature/settings/updater';
import { preferences, updater } from '../../../../feature/updater';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { previewNotes, UpdateNotesDialog } from './UpdateNotesDialog';

const row = 'flex-row flex-wrap items-center justify-between gap-2 py-3';
const label = 'text-sm text-foreground';
const hint = 'text-xs leading-5 text-muted-foreground';
const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;
function status() {
  const { progress, update, phase } = updater;
  const version = update()?.version;
  switch (phase()) {
    case 'idle':
      return '';
    case 'checking':
      return '正在检查更新…';
    case 'current':
      return '已是最新版本';
    case 'available':
      return `${version} 已发布${update()?.canInstall ? '' : '，请手动下载安装'}`;
    case 'downloading': {
      const { received, total } = progress();
      return `正在下载 ${version} · ${mb(received)}${total ? ` / ${mb(total)} (${Math.floor((received / total) * 100)}%)` : ''}`;
    }
    case 'ready':
      return `${version} 已下载，重启后生效`;
    case 'installing':
      return '正在准备安装…';
    case 'scheduled':
      return '从托盘退出 Vadu 时安装，关闭窗口不会退出应用';
    case 'skipped':
      return `已跳过 ${preferences().skippedVersion}，手动检查可再次查看`;
  }
}

export function AboutPage() {
  const page = useSettingsPage('操作失败，请稍后重试。');
  const preview = signal<ReturnType<typeof previewNotes> | null>(null);
  const linkError = signal('');
  const { update, phase, canCheck } = updater;
  const currentVersion = shellInfo().version ?? appInfo().version;
  const save = (patch: Partial<UpdatePreferences>) =>
    void page.run(() => Settings.setUpdater(patch));
  async function releases() {
    linkError.set('');
    try {
      const result = await openUrl(
        'https://github.com/TaterDoge/vadu/releases',
      );
      if (!result.opened) throw new Error();
    } catch {
      linkError.set(
        '无法打开发布页面，请访问 github.com/TaterDoge/vadu/releases。',
      );
    }
  }
  const problem = () => page.error() || linkError() || updater.error();
  return (
    <View testID="settings-about-page" class="gap-3">
      <Card style={{ paddingVertical: 0 }}>
        <CardContent style={{ gap: 0, paddingHorizontal: 16 }}>
          <View class={row}>
            <View class="gap-1">
              <Text class={label}>版本</Text>
              <If when={status()}>
                <Text class={hint}>{status()}</Text>
              </If>
            </View>
            <View class="flex-row flex-wrap items-center gap-1">
              <Text class="mr-2 text-sm text-muted-foreground">
                v{currentVersion}
              </Text>
              <If when={phase() === 'available'}>
                <If when={update()?.canInstall}>
                  <Button size="sm" onPress={() => void updater.download()}>
                    下载更新
                  </Button>
                </If>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!page.ready()}
                  onPress={() => void page.run(updater.skip)}
                >
                  跳过此版本
                </Button>
              </If>
              <If when={phase() === 'downloading'}>
                <Button size="sm" variant="outline" onPress={updater.cancel}>
                  取消下载
                </Button>
              </If>
              <If when={phase() === 'ready'}>
                <Button
                  size="sm"
                  variant="outline"
                  onPress={() => void updater.install(true)}
                >
                  退出时安装
                </Button>
              </If>
              <If when={phase() === 'ready' || phase() === 'scheduled'}>
                <Button size="sm" onPress={() => void updater.install(false)}>
                  立即重启并更新
                </Button>
              </If>
              <If when={canCheck() || phase() === 'checking'}>
                <Button
                  size="sm"
                  variant="ghost"
                  testID="check-update"
                  disabled={!canCheck()}
                  onPress={() => void checkManually()}
                >
                  检查更新
                </Button>
              </If>
              <Button size="sm" variant="ghost" onPress={() => void releases()}>
                打开发布页面
              </Button>
            </View>
          </View>
          <If when={problem()}>
            <Text class="pb-3 text-xs text-destructive">{problem()}</Text>
          </If>
          <Separator />
          <View class={row}>
            <Text class={label}>更新内容</Text>
            <Button
              variant="ghost"
              size="sm"
              accessibilityLabel="查看更新内容"
              onPress={() =>
                preview.set(previewNotes(currentVersion ?? '', update()))
              }
            >
              查看详情
            </Button>
          </View>
          <Separator />
          <View class={row}>
            <Text class={label}>自动检查更新</Text>
            <Switch
              size="sm"
              testID="auto-check"
              accessibilityLabel="自动检查更新"
              disabled={!page.ready()}
              checked={preferences().autoCheck}
              onCheckedChange={(autoCheck) => save({ autoCheck })}
            />
          </View>
          <Separator />
          <View class={row}>
            <Text class={label}>检查更新间隔</Text>
            <Tabs
              value={String(preferences().intervalMinutes)}
              onValueChange={(value) =>
                save({ intervalMinutes: Number(value) })
              }
            >
              <TabsList size="sm" accessibilityLabel="检查更新间隔">
                {intervals.map((minutes) => (
                  <TabsTrigger
                    testID={`interval-${minutes}`}
                    disabled={!page.ready() || !preferences().autoCheck}
                    value={String(minutes)}
                  >
                    {minutes === 30 ? '30 分钟' : `${minutes / 60} 小时`}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </View>
          <Text class={hint}>
            间隔仅用于后台检查。启动应用或设置窗口获得焦点时会立即检查。
          </Text>
          <Separator />
          <View class={row}>
            <View class="min-w-0 flex-1 gap-1">
              <Text class={label}>自动下载更新</Text>
              <Text class={hint}>后台发现新版本时下载，安装前仍需确认。</Text>
            </View>
            <Switch
              size="sm"
              testID="auto-download"
              accessibilityLabel="自动下载更新"
              disabled={!page.ready() || !preferences().autoCheck}
              checked={preferences().autoDownload}
              onCheckedChange={(autoDownload) => save({ autoDownload })}
            />
          </View>
        </CardContent>
      </Card>
      <UpdateNotesDialog
        preview={preview()}
        close={() => preview.set(null)}
        releases={releases}
      />
    </View>
  );
}
