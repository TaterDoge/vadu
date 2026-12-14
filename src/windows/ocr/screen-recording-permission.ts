import { AlertDialog } from 'nsh/base';

import { openScreenRecordingSettings } from '../../feature/permissions/screen-recording';

export async function showScreenRecordingPermissionDialog(): Promise<void> {
  const { action } = await AlertDialog.show({
    title: '需要屏幕录制权限',
    description:
      '请前往「系统设置 → 隐私与安全性 → 录屏与系统录音」页面，为 vadu 启用权限。',
    actions: [
      { id: 'cancel', label: '取消', role: 'cancel' },
      { id: 'open-settings', label: '打开系统设置', role: 'default' },
    ],
  });
  if (action === 'open-settings') await openScreenRecordingSettings();
}
