import { cleanup, signal, Text, View, type ViewStyle } from 'nsh';

import { Button, buttonGlyph, type ButtonProps } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { colors } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import { PasswordToggle } from '../../../../components/PasswordToggle';
import { Settings } from '../../../../feature/settings';
import {
  pickBackup,
  writeBackup,
} from '../../../../feature/settings/backup/files';
import { transferBackup } from '../../../../feature/settings/backup/webdav';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { holdSettingsFocus } from '../../open';
import { useBackupFeedback } from './BackupFeedback';

type Pending = 'export' | 'upload' | ReturnType<typeof Settings.prepareRestore>;

export function BackupPage(props: { toastStyle: () => ViewStyle }) {
  const { show, dismiss, Feedback } = useBackupFeedback(props.toastStyle);
  const { ready, run } = useSettingsPage(
    '操作失败，请检查配置存储后重试。',
    (message) => {
      show('error', message);
    },
  );
  const directory = signal('');
  const username = signal('');
  // 整段替换地址时可能短暂为空，按当前来源决定是否回填和发送。
  const origin = () => URL.parse(directory().trim())?.origin;
  const credential = signal<{
    origin?: string;
    password: string;
  } | null>(null);
  function setPassword(password: string) {
    credential.set({ origin: origin(), password });
  }
  function password() {
    const saved = credential();
    return saved && (!saved.origin || saved.origin === origin())
      ? saved.password
      : '';
  }
  // 先输入密码时，等地址编辑结束再绑定，避免绑定到未输完的主机名。
  function bindPassword() {
    const value = password();
    if (value) setPassword(value);
  }
  function connection() {
    return {
      directory: directory(),
      username: username(),
      password: password(),
    };
  }
  const saveErrorId = 'backup-save-error';
  function saveConnection() {
    const data = connection();
    if (!origin() || !data.username.trim() || !data.password) return;
    void Settings.saveWebDav(data).then(
      () => {
        if (!controller.signal.aborted) dismiss(saveErrorId);
      },
      () => {
        if (!controller.signal.aborted)
          show('error', '未能保存本机 WebDAV 登录信息。', saveErrorId);
      },
    );
  }
  const loading = signal(true);
  const busy = signal(false);
  const disabled = () => !ready() || loading() || busy();
  // 关闭动画结束前保留当前内容，避免退出时闪现恢复提示。
  const dialogOpen = signal(false);
  const pending = signal<Pending | null>(null);
  const includeKeys = signal(false);
  function openDialog(action: Pending) {
    includeKeys.set(false);
    pending.set(action);
    dialogOpen.set(true);
  }
  const controller = new AbortController();
  cleanup(() => {
    controller.abort();
    credential.set(null);
  });
  void run(async () => {
    const saved = await Settings.readWebDav();
    if (!saved || controller.signal.aborted) return;
    directory.set(saved.directory);
    username.set(saved.username);
    setPassword(saved.password);
  }).finally(() => loading.set(false));

  async function perform(action: () => Promise<string | void>) {
    if (disabled()) return;
    busy.set(true);
    // 短操作直接显示结果，避免加载提示一闪而过。
    const timer = setTimeout(() => {
      if (!controller.signal.aborted) show('loading', '正在处理…');
    }, 300);
    try {
      await run(async () => {
        const message = await action();
        if (controller.signal.aborted) return;
        if (message) show('success', message);
        else dismiss();
      });
    } finally {
      clearTimeout(timer);
      busy.set(false);
    }
  }

  async function exportFile(keys: boolean) {
    const release = holdSettingsFocus({ restoreFocus: true });
    try {
      return await writeBackup(await Settings.createBackup(keys));
    } finally {
      release();
    }
  }

  async function importFile() {
    const release = holdSettingsFocus({ restoreFocus: true });
    try {
      const json = await pickBackup();
      if (json !== null && !controller.signal.aborted)
        openDialog(Settings.prepareRestore(json));
    } finally {
      release();
    }
  }

  async function transfer(upload: boolean, keys = false) {
    const json = await transferBackup(
      connection(),
      AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
      upload ? await Settings.createBackup(keys) : undefined,
    );
    if (controller.signal.aborted) return;
    if (json !== null) openDialog(Settings.prepareRestore(json));
    else return '已上传到 WebDAV。';
  }

  function confirm() {
    const action = pending();
    const keys = includeKeys();
    if (!dialogOpen() || !action) return;
    dialogOpen.set(false);
    void perform(async () => {
      if (action === 'export') return exportFile(keys);
      if (action === 'upload') return transfer(true, keys);
      await action.restore(keys);
      return '已恢复配置。请为缺少 API Key 的服务商重新填写密钥。';
    });
  }
  const title = () =>
    pending() === 'export'
      ? '导出 JSON'
      : pending() === 'upload'
        ? '上传到 WebDAV？'
        : '覆盖本地配置？';
  const description = () => {
    const action = pending();
    if (!action) return '';
    if (action === 'export')
      return '勾选后，API Key 将以明文写入 JSON 文件。请妥善保管备份。';
    if (action === 'upload') return '将在指定目录创建或覆盖 vadu-backup.json。';
    return `备份含 ${action.profiles} 个服务商、${action.templates} 条自定义模板。恢复将替换全部本地设置和模板，默认保留本机 API Key。请只恢复可信备份。`;
  };
  const keyLabel = () => {
    const action = pending();
    if (typeof action === 'string') return '包含服务商 API Key';
    return action?.keyCount
      ? `恢复 ${action.keyCount} 个 API Key，覆盖对应的本机密钥`
      : '';
  };

  return (
    <View testID="settings-backup-page" class="gap-5">
      <Feedback />
      <Card>
        <CardContent class="gap-3">
          <Text role="header" class="text-sm font-semibold text-foreground">
            本地备份
          </Text>
          <Text class="text-xs leading-5 text-muted-foreground">
            备份包含通用设置、外观、快捷键、朗读、服务商、工具模型及全部自定义提示词和模板。
          </Text>
          <View class="flex-row flex-wrap gap-2">
            <BackupButton
              testID="backup-export"
              name="cloud-download"
              disabled={disabled()}
              onPress={() => openDialog('export')}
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
            填写已有的 HTTPS 目录，备份文件名为 vadu-backup.json。
          </Text>
          <Input
            testID="backup-directory"
            accessibilityLabel="WebDAV 目录地址"
            placeholder="https://example.com/dav/vadu/"
            value={directory()}
            autoCorrect={false}
            autoCapitalize="none"
            disabled={disabled()}
            onBlur={bindPassword}
            onValueChange={(value) => {
              directory.set(value);
              saveConnection();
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
                onValueChange={(value) => {
                  username.set(value);
                  saveConnection();
                }}
              />
            </View>
            <View style={{ flexBasis: 160, flexGrow: 1 }}>
              <PasswordInput
                testID="backup-password"
                accessibilityLabel="WebDAV 密码"
                placeholder="密码或应用专用密码"
                autoCorrect={false}
                autoCapitalize="none"
                value={password()}
                disabled={disabled()}
                onValueChange={(value) => {
                  setPassword(value);
                  saveConnection();
                }}
              >
                <PasswordToggle />
              </PasswordInput>
            </View>
          </View>
          <View class="flex-row flex-wrap gap-2">
            <BackupButton
              testID="backup-upload"
              name="cloud-upload"
              disabled={disabled()}
              onPress={() => openDialog('upload')}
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
      <Dialog
        open={dialogOpen()}
        onOpenChange={(open) => dialogOpen.set(open)}
        onClose={() => {
          if (!dialogOpen()) pending.set(null);
        }}
      >
        <DialogContent
          style={{ backgroundColor: colors.card }}
          role="alertdialog"
          accessibilityLabel={title()}
          accessibilityDescription={description()}
          closeOnBackdropPress={false}
        >
          <DialogTitle>{title()}</DialogTitle>
          <DialogDescription>{description()}</DialogDescription>
          <If when={keyLabel()}>
            <Checkbox
              testID="backup-include-keys"
              checked={includeKeys()}
              onCheckedChange={(value) => includeKeys.set(value)}
            >
              {keyLabel()}
            </Checkbox>
          </If>
          <DialogFooter>
            <Button
              variant="secondary"
              testID="backup-cancel"
              onPress={() => dialogOpen.set(false)}
            >
              取消
            </Button>
            <Button
              testID="backup-confirm"
              variant={pending() === 'export' ? 'default' : 'destructive'}
              onPress={confirm}
            >
              {pending() === 'export'
                ? '确认导出'
                : pending() === 'upload'
                  ? '确认上传'
                  : '确认恢复'}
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
