import { Picker } from 'nsh';
import { BackupFile } from 'vadu-backup';

import { invalidConfig, SettingsError } from '../validation';
import { backupLimit } from './commands';

export async function pickBackup() {
  let picked;
  try {
    [picked] = await Picker.pickFiles({
      multiple: false,
      filters: [{ name: 'JSON', extensions: ['json'] }],
      maxSize: backupLimit,
    });
  } catch {
    throw new SettingsError(
      'BACKUP_PICK_FAILED',
      '无法打开文件选择器，请重试。',
    );
  }
  if (!picked) return null;
  if (!picked.name.toLowerCase().endsWith('.json'))
    throw invalidConfig('请选择 .json 格式的备份文件。');
  if (!picked.file) throw invalidConfig('备份文件不能超过 8 MiB。');
  try {
    return await picked.file.text();
  } catch {
    throw new SettingsError('BACKUP_READ_FAILED', '无法读取备份文件。');
  }
}

export async function writeBackup(json: string) {
  try {
    const file = await BackupFile.save(json);
    if (file) return '已导出：' + file;
  } catch {
    throw new SettingsError(
      'BACKUP_WRITE_FAILED',
      '无法保存备份，请选择可写位置并使用 .json 扩展名。',
    );
  }
}
