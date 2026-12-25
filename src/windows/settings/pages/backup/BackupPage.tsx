import { cleanup, signal, Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonGlyph, type ButtonProps } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import { Settings } from '../../../../feature/settings';
import {
  pickBackup,
  writeBackup,
} from '../../../../feature/settings/backup/files';
import { transferBackup } from '../../../../feature/settings/backup/webdav';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { holdSettingsFocus } from '../../open';

// 只在本次运行期间记住地址和用户名。密码随页面销毁。
let lastDirectory = '';
let lastUsername = '';
type Pending = 'upload' | ReturnType<typeof Settings.prepareRestore>;

export function BackupPage() {
  const { ready, error, run } =
    useSettingsPage('操作失败，请检查配置存储后重试。');
  const directory = signal(lastDirectory);
  const username = signal(lastUsername);
  const password = signal('');
  const busy = signal(false);
  const disabled = () => !ready() || busy();
  const status = signal('');
  const pending = signal<Pending | null>(null);
  const controller = new AbortController();
  cleanup(() => {
    controller.abort();
    password.set('');
  });

  async function perform(action: () => Promise<string | void>) {
    if (disabled()) return;
    busy.set(true);
    error.set('');
    status.set('');
    try {
      await run(async () => {
        const message = await action();
        if (message && !controller.signal.aborted) status.set(message);
      });
    } finally {
      busy.set(false);
    }
  }

  async function exportFile() {
    const release = holdSettingsFocus({ restoreFocus: true });
    try {
      return await writeBackup(await Settings.createBackup());
    } finally {
      release();
    }
  }

  async function importFile() {
    const release = holdSettingsFocus({ restoreFocus: true });
    try {
      const json = await pickBackup();
      if (json !== null && !controller.signal.aborted)
        pending.set(Settings.prepareRestore(json));
    } finally {
      release();
    }
  }

  async function transfer(upload: boolean) {
    const connection = {
      directory: directory(),
      username: username(),
      password: password(),
    };
    const json = await transferBackup(
      connection,
      AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
      upload ? await Settings.createBackup() : undefined,
    );
    if (controller.signal.aborted) return;
    lastDirectory = connection.directory;
    lastUsername = connection.username;
    if (json !== null) pending.set(Settings.prepareRestore(json));
    else return '已上传到 WebDAV。';
  }

  function confirm() {
    const action = pending();
    pending.set(null);
    if (!action) return;
    void perform(async () => {
      if (action === 'upload') return transfer(true);
      await action.restore();
      return '已恢复配置。请为缺少 API Key 的服务商重新填写密钥。';
    });
  }
  const title = () =>
    pending() === 'upload' ? '上传到 WebDAV？' : '覆盖本地配置？';
  const description = () => {
    const action = pending();
    if (!action) return '';
    if (action === 'upload')
      return '将在指定目录创建 vadu-backup.json，已有同名文件会被覆盖。';
    return `备份含 ${action.profiles} 个服务商、${action.templates} 条自定义模板。恢复将替换全部本地设置和模板，保留本机单独存储的 API Key。请只恢复可信备份。`;
  };

  return (
    <View testID="settings-backup-page" class="gap-5">
      <Card>
        <CardContent class="gap-3">
          <Text role="header" class="text-sm font-semibold text-foreground">
            本地备份
          </Text>
          <Text class="text-xs leading-5 text-muted-foreground">
            备份包含通用设置、外观、快捷键、朗读、服务商、工具模型及全部自定义提示词和模板。JSON
            文件未加密，不含 API Key 和 WebDAV 账号信息。
          </Text>
          <View class="flex-row flex-wrap gap-2">
            <BackupButton
              testID="backup-export"
              name="cloud-download"
              disabled={disabled()}
              onPress={() => void perform(exportFile)}
              label="导出 JSON"
            />
            <BackupButton
              testID="backup-import"
              variant="outline"
              name="cloud-upload"
              disabled={disabled()}
              onPress={() => void perform(importFile)}
              label="导入 JSON"
            />
          </View>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="gap-3">
          <Text role="header" class="text-sm font-semibold text-foreground">
            WebDAV
          </Text>
          <Text class="text-xs leading-5 text-muted-foreground">
            填写已有的 HTTPS 目录，备份文件名为
            vadu-backup.json。密码仅在本页使用。
          </Text>
          <Input
            testID="backup-directory"
            accessibilityLabel="WebDAV 目录地址"
            placeholder="https://example.com/dav/vadu/"
            value={directory()}
            autoCorrect={false}
            autoCapitalize="none"
            disabled={disabled()}
            onValueChange={(value) => {
              directory.set(value);
              password.set('');
            }}
          />
          <View class="flex-row flex-wrap gap-3">
            <View style={{ flexBasis: 160, flexGrow: 1 }}>
              <Input
                testID="backup-username"
                accessibilityLabel="WebDAV 用户名"
                placeholder="用户名"
                value={username()}
                autoCorrect={false}
                autoCapitalize="none"
                disabled={disabled()}
                onValueChange={(value) => username.set(value)}
              />
            </View>
            <View style={{ flexBasis: 160, flexGrow: 1 }}>
              <Input
                testID="backup-password"
                accessibilityLabel="WebDAV 密码"
                placeholder="密码或应用专用密码"
                masked
                autoCorrect={false}
                autoCapitalize="none"
                value={password()}
                disabled={disabled()}
                onValueChange={(value) => password.set(value)}
              />
            </View>
          </View>
          <View class="flex-row flex-wrap gap-2">
            <BackupButton
              testID="backup-upload"
              name="cloud-upload"
              disabled={disabled()}
              onPress={() => pending.set('upload')}
              label="上传备份"
            />
            <BackupButton
              testID="backup-download"
              name="cloud-download"
              variant="outline"
              disabled={disabled()}
              onPress={() => void perform(() => transfer(false))}
              label="从 WebDAV 恢复"
            />
          </View>
        </CardContent>
      </Card>
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
      <If when={busy() || status()}>
        <Text class="text-sm text-foreground">
          {busy() ? '正在处理…' : status()}
        </Text>
      </If>
      <Dialog
        open={pending() !== null}
        onOpenChange={(open) => {
          if (!open) pending.set(null);
        }}
      >
        <DialogContent
          role="alertdialog"
          accessibilityLabel={title()}
          accessibilityDescription={description()}
          closeOnBackdropPress={false}
        >
          <DialogTitle>{title()}</DialogTitle>
          <DialogDescription>{description()}</DialogDescription>
          <DialogFooter>
            <Button
              variant="secondary"
              testID="backup-cancel"
              onPress={() => pending.set(null)}
            >
              取消
            </Button>
            <Button
              testID="backup-confirm"
              variant="destructive"
              onPress={confirm}
            >
              {pending() === 'upload' ? '确认上传' : '确认恢复'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </View>
  );
}

function BackupButton(
  props: Pick<ButtonProps, 'testID' | 'variant' | 'disabled' | 'onPress'> & {
    name: 'cloud-download' | 'cloud-upload';
    label: string;
  },
) {
  const interaction = KubaiIcon.interaction();
  const glyph = buttonGlyph(props.variant);
  return (
    <Button
      testID={props.testID}
      variant={props.variant}
      disabled={props.disabled}
      onPress={props.onPress}
      accessibilityLabel={props.label}
      {...interaction.events}
    >
      <KubaiIcon
        name={props.name}
        size={glyph.size}
        primary={glyph.tint}
        interaction={interaction}
        disabled={props.disabled}
      />
      {props.label}
    </Button>
  );
}
