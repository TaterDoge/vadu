import { signal, Storage } from 'nsh';

import { isRecord } from '../../lib/utils/record';
import {
  type AppSettings,
  decodeSettings,
  defaultSettings,
  encodeSettings,
} from './document';
import { SettingsError } from './validation';

export type { AppSettings } from './document';

const CONFIG_KEY = 'vadu.config';
const current = signal<AppSettings | null>(null);
export const currentSettings = () => current();

async function persist(settings: AppSettings) {
  try {
    await Storage.setItem(CONFIG_KEY, encodeSettings(settings));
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
  action: (
    settings: AppSettings,
    commit: () => Promise<void>,
    initialize: boolean,
  ) => T | Promise<T>,
): Promise<T> {
  const result = queue.then(async () => {
    const saved = await Storage.getItem(CONFIG_KEY);
    const decoded = decodeSettings(saved);
    const settings = decoded ?? defaultSettings();
    return action(settings, () => persist(settings), decoded === null);
  });
  queue = result.catch(() => {});
  return result;
}

export function readSettings() {
  return withSettings(async (settings, commit, initialize) => {
    // 缺失或不符合当前结构的数据直接初始化为默认配置。
    if (initialize) await commit();
    else current.set(settings);
    return settings;
  });
}

let loading: Promise<AppSettings> | undefined;

// 页面共享同一次初始化。显式读取与写入仍通过队列访问最新文档。
export function loadSettings(): Promise<AppSettings> {
  const settings = current();
  if (settings) return Promise.resolve(settings);
  loading ??= readSettings().finally(() => {
    loading = undefined;
  });
  return loading;
}

export function updateSettings(
  change: (settings: AppSettings) => void | Promise<void>,
) {
  return withSettings(async (settings, commit) => {
    await change(settings);
    await commit();
    return settings;
  });
}
