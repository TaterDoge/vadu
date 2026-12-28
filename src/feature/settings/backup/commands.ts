import { isRecord } from '../../../lib/utils/record';
import { decodeSettings, encodeSettings } from '../document';
import { commitWithProfileKeys, readBoundKey } from '../providers/commands';
import { isValidApiKey } from '../providers/config';
import { withSettings } from '../store';
import { invalidConfig } from '../validation';

export const backupLimit = 8 * 1024 * 1024;
export function checkSize(bytes: number) {
  if (bytes > backupLimit) throw invalidConfig('备份文件不能超过 8 MiB。');
}

type BackupKey = { id: string; baseUrl: string; key: string };

export function createBackup(includeKeys = false) {
  return withSettings('all', async (settings) => {
    let json = encodeSettings(settings, {});
    if (includeKeys) {
      const apiKeys: BackupKey[] = [];
      for (const { id, baseUrl } of settings.profiles) {
        const key = await readBoundKey(id, baseUrl);
        if (key !== null) apiKeys.push({ id, baseUrl, key });
      }
      json = JSON.stringify({ ...JSON.parse(json), apiKeys });
    }
    checkSize(new TextEncoder().encode(json).length);
    return json;
  });
}

// 普通加载会为缺失或无效字段补默认值。整份恢复前检查所有待写入字段，避免静默重置。
function matches(expected: unknown, raw: unknown): boolean {
  if (Array.isArray(expected))
    return (
      Array.isArray(raw) &&
      expected.length === raw.length &&
      expected.every((item, i) => matches(item, raw[i]))
    );
  if (isRecord(expected))
    return (
      isRecord(raw) &&
      Object.keys(expected).every((key) => matches(expected[key], raw[key]))
    );
  return expected === raw;
}

export function prepareRestore(json: string) {
  checkSize(new TextEncoder().encode(json).length);
  const invalid = () =>
    invalidConfig('备份格式无效或内容不完整，请选择完整的 vadu 备份。');
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw invalid();
  }
  if (!isRecord(raw) || !isRecord(raw.settings)) throw invalid();
  const { settings, protectedData } = decodeSettings(json);
  if (
    Object.keys(protectedData).length ||
    !matches(JSON.parse(encodeSettings(settings, {})), raw)
  )
    throw invalid();
  const keys: BackupKey[] = [];
  if (raw.apiKeys !== undefined) {
    if (!Array.isArray(raw.apiKeys)) throw invalid();
    const addresses = new Map(
      settings.profiles.map(({ id, baseUrl }) => [id, baseUrl]),
    );
    for (const item of raw.apiKeys) {
      if (!isRecord(item)) throw invalid();
      const { id, baseUrl, key } = item;
      if (
        typeof id !== 'string' ||
        typeof baseUrl !== 'string' ||
        addresses.get(id) !== baseUrl ||
        typeof key !== 'string' ||
        !isValidApiKey(key)
      )
        throw invalid();
      addresses.delete(id);
      keys.push({ id, baseUrl, key });
    }
  }
  return {
    keyCount: keys.length,
    profiles: settings.profiles.length,
    templates:
      settings.translationPrompts.custom.length +
      settings.dictionary.custom.length +
      settings.sentencePrompts.custom.length,
    restore: (includeKeys = false) =>
      withSettings('all', async (current, commit) => {
        Object.assign(current, settings);
        await commitWithProfileKeys(includeKeys ? keys : [], commit);
      }),
  };
}
