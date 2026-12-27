import { signal } from 'nsh';

import { isRecord } from '../../lib/utils/record';
import { appStorage } from '../storage';
import {
  type AppSettings,
  decodeSettings,
  encodeSettings,
  type ProtectedData,
} from './document';
import { SettingsError } from './validation';

export type { AppSettings } from './document';

const CONFIG_KEY = 'vadu.config';
const current = signal<AppSettings | null>(null);
export const currentSettings = () => current();

async function persist(settings: AppSettings, protectedData: ProtectedData) {
  try {
    await appStorage.setItem(
      CONFIG_KEY,
      encodeSettings(settings, protectedData),
    );
  } catch (error) {
    if (isRecord(error) && error.code === 'ERR_NSH_QUOTA_EXCEEDED') {
      throw new SettingsError('STORAGE_FULL', '配置存储空间不足，修改未保存。');
    }
    throw error;
  }
  current.set(settings);
}

// 配置和独立凭据共用队列，避免请求读到尚未提交的地址与密钥组合。
let queue: Promise<unknown> = Promise.resolve();

export function withSettings<T>(
  section: keyof AppSettings | 'all' | null,
  action: (
    settings: AppSettings,
    commit: () => Promise<void>,
    initialize: boolean,
  ) => T | Promise<T>,
): Promise<T> {
  const result = queue.then(async () => {
    const saved = await appStorage.getItem(CONFIG_KEY);
    const { settings, protectedData } = decodeSettings(saved);
    if (section === 'all' && Object.keys(protectedData).length) {
      throw new SettingsError(
        'INVALID_CONFIG',
        '本地配置损坏，已保留原数据。请修复后再备份或恢复。',
      );
    }
    if (section && section in protectedData) {
      const name =
        section === 'profiles'
          ? '服务商'
          : section === 'dictionary'
            ? '词典'
            : section === 'sentencePrompts'
              ? '长难句分析'
              : '提示词';
      throw new SettingsError(
        'INVALID_CONFIG',
        name + '配置损坏，已保留原数据。请修复后重试。',
      );
    }
    return action(
      settings,
      () => persist(settings, protectedData),
      saved === null,
    );
  });
  queue = result.catch(() => {});
  return result;
}

export function readSettings(onInitialized?: () => void) {
  return withSettings(null, async (settings, commit, initialize) => {
    if (initialize) {
      await commit();
      onInitialized?.();
    } else current.set(settings);
    return settings;
  });
}

let loading: Promise<AppSettings> | undefined;

// 页面共享同一次初始化。显式读取与写入仍通过队列访问最新文档。
export function loadSettings(onInitialized?: () => void): Promise<AppSettings> {
  const settings = current();
  if (settings) return Promise.resolve(settings);
  loading ??= readSettings(onInitialized).finally(() => {
    loading = undefined;
  });
  return loading;
}

export function updateSettings(
  section: keyof AppSettings,
  change: (settings: AppSettings) => void | Promise<void>,
) {
  return withSettings(section, async (settings, commit) => {
    await change(settings);
    await commit();
    return settings;
  });
}
