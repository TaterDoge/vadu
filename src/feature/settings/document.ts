import { hasFields } from '../../lib/utils/record';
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
import { SettingsError } from './validation';

export type AppSettings = {
  appearance: AppearanceSettings;
  general: GeneralSettings;
  shortcuts: ShortcutBinding[];
  speechProvider: SpeechProvider;
  translationPrompts: TranslationPromptSettings;
  profiles: ProviderProfile[];
};

export function decodeSettings(saved: string | null): AppSettings | null {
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
      translationPrompts: decodeTranslationPrompts(settings.translationPrompts),
      profiles: decodeProfiles(value.profiles),
    };
  } catch (cause) {
    // 数据不符合当前结构就按默认初始化；开发阶段不做历史兼容。
    if (cause instanceof SettingsError) return null;
    throw cause;
  }
}

export function defaultSettings(): AppSettings {
  return {
    appearance: { ...defaultAppearance },
    general: { ...defaultGeneral },
    shortcuts: defaultShortcuts(),
    speechProvider: defaultSpeechProvider,
    translationPrompts: { ...defaultTranslationPrompts, custom: [] },
    profiles: [],
  };
}

export function encodeSettings(settings: AppSettings): string {
  const {
    appearance,
    general,
    shortcuts,
    speechProvider,
    translationPrompts,
    profiles,
  } = settings;
  return JSON.stringify({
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
      translationPrompts,
    },
    profiles,
  });
}
