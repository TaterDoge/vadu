import { signal, Storage } from 'nsh';

import {
  type AppearanceSettings,
  decodeAppearance,
  defaultAppearance,
} from './appearance/config';
import {
  decodeGeneral,
  defaultGeneral,
  type GeneralSettings,
} from './general/config';
import { decodeOcr, defaultOcr, type OcrSettings } from './ocr/config';
import {
  decodeTranslationPrompts,
  defaultTranslationPrompts,
  type TranslationPromptSettings,
} from './prompts/config';
import { decodeProfiles, type ProviderProfile } from './providers/config';
import {
  decodeShortcuts,
  defaultShortcuts,
  type ShortcutBinding,
} from './shortcuts/config';
import {
  decodeSpeechProvider,
  defaultSpeechProvider,
  type SpeechProvider,
} from './speech/config';
import { hasFields, isRecord, SettingsError } from './validation';

const CONFIG_KEY = 'vadu.config';

export type AppSettings = {
  appearance: AppearanceSettings;
  general: GeneralSettings;
  shortcuts: ShortcutBinding[];
  speechProvider: SpeechProvider;
  ocr: OcrSettings;
  translationPrompts: TranslationPromptSettings;
  profiles: ProviderProfile[];
};

function decode(saved: string | null): AppSettings | null {
  if (saved === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    return null;
  }
  try {
    if (!hasFields(value, ['settings', 'profiles'])) return null;
    const settings = value.settings;
    if (
      !hasFields(settings, [
        'appearance',
        'general',
        'shortcuts',
        'speechProvider',
        'ocr',
        'translationPrompts',
      ])
    ) {
      return null;
    }
    return {
      appearance: decodeAppearance(settings.appearance),
      general: decodeGeneral(settings.general),
      shortcuts: decodeShortcuts(settings.shortcuts),
      speechProvider: decodeSpeechProvider(settings.speechProvider),
      ocr: decodeOcr(settings.ocr),
      translationPrompts: decodeTranslationPrompts(settings.translationPrompts),
      profiles: decodeProfiles(value.profiles),
    };
  } catch (cause) {
    // 数据不符合当前结构就按默认初始化；开发阶段不做历史兼容。
    if (cause instanceof SettingsError) return null;
    throw cause;
  }
}

function defaults(): AppSettings {
  return {
    appearance: { ...defaultAppearance },
    general: { ...defaultGeneral },
    shortcuts: defaultShortcuts(),
    speechProvider: defaultSpeechProvider,
    ocr: { ...defaultOcr },
    translationPrompts: { ...defaultTranslationPrompts, custom: [] },
    profiles: [],
  };
}

const current = signal<AppSettings | null>(null);
export const currentSettings = () => current();

async function persist(settings: AppSettings) {
  const {
    appearance,
    general,
    shortcuts,
    speechProvider,
    ocr,
    translationPrompts,
    profiles,
  } = settings;
  try {
    await Storage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        settings: {
          appearance,
          general,
          // `global` 由默认表推导，不写入存储。
          shortcuts: shortcuts.map(({ id, keystroke, enabled }) => ({
            id,
            keystroke,
            enabled,
          })),
          speechProvider,
          ocr,
          translationPrompts,
        },
        profiles,
      }),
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
  action: (
    settings: AppSettings,
    commit: () => Promise<void>,
    initialize: boolean,
  ) => T | Promise<T>,
): Promise<T> {
  const result = queue.then(async () => {
    const saved = await Storage.getItem(CONFIG_KEY);
    const decoded = decode(saved);
    const settings = decoded ?? defaults();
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
