import { isRecord } from '../../lib/utils/record';
import {
  type AppearanceSettings,
  decodeAppearance,
  defaultAppearance,
} from './appearance/config';
import {
  decodeDictionarySettings,
  defaultDictionarySettings,
  type DictionarySettings,
} from './dictionary/config';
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
import {
  decodeProfiles,
  decodeUtilityModel,
  type ProviderProfile,
  type UtilityModel,
} from './providers/config';
import {
  decodeSentencePrompts,
  defaultSentencePrompts,
} from './sentence/config';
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
import {
  decodeUpdater,
  defaultUpdater,
  type UpdatePreferences,
} from './updater';
import { invalidConfig, SettingsError } from './validation';

export type AppSettings = {
  appearance: AppearanceSettings;
  general: GeneralSettings;
  updater: UpdatePreferences;
  shortcuts: ShortcutBinding[];
  speechProvider: SpeechProvider;
  translationPrompts: TranslationPromptSettings;
  dictionary: DictionarySettings;
  sentencePrompts: TranslationPromptSettings;
  profiles: ProviderProfile[];
  utilityModel: UtilityModel;
};

function restore<T>(decode: () => T, fallback: T): T {
  try {
    return decode();
  } catch (cause) {
    if (cause instanceof SettingsError) return fallback;
    throw cause;
  }
}

function preferences<T extends object>(
  value: unknown,
  defaults: T,
  decode: (value: unknown) => T,
): T {
  const complete = restore(() => decode(value), null);
  if (complete) return complete;
  let result = { ...defaults };
  if (!isRecord(value)) return result;
  for (const key of Object.keys(defaults)) {
    if (!Object.hasOwn(value, key)) continue;
    result = restore(() => decode({ ...result, [key]: value[key] }), result);
  }
  return result;
}

export type ProtectedData = Partial<
  Record<
    'profiles' | 'translationPrompts' | 'dictionary' | 'sentencePrompts',
    unknown
  >
>;

export function decodeSettings(saved: string | null) {
  const protectedData: ProtectedData = {};
  const settings = defaultSettings();
  // 首次启动可能直接进入翻译浮窗，保留待引导标记供下次打开设置时使用。
  if (saved === null) {
    settings.general.onboardingPending = true;
    return { settings, protectedData };
  }
  const damaged = () =>
    invalidConfig('配置文件损坏，已保留原数据。请修复配置后重试。');
  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    throw damaged();
  }
  if (!isRecord(value)) throw damaged();
  const raw = value.settings === undefined ? {} : value.settings;
  if (!isRecord(raw)) throw damaged();

  settings.appearance = preferences(
    raw.appearance,
    defaultAppearance,
    decodeAppearance,
  );
  settings.updater = preferences(raw.updater, defaultUpdater, decodeUpdater);
  settings.general = preferences(raw.general, defaultGeneral, decodeGeneral);
  settings.shortcuts = decodeShortcuts(raw.shortcuts);
  settings.speechProvider = restore(
    () => decodeSpeechProvider(raw.speechProvider),
    defaultSpeechProvider,
  );

  if (value.profiles !== undefined) {
    const profiles = restore(() => decodeProfiles(value.profiles), null);
    if (profiles) settings.profiles = profiles;
    else protectedData.profiles = value.profiles;
  }
  settings.utilityModel = decodeUtilityModel(
    raw.utilityModel,
    settings.profiles,
  );
  if (raw.translationPrompts !== undefined) {
    const prompts = restore(
      () => decodeTranslationPrompts(raw.translationPrompts),
      null,
    );
    if (prompts) settings.translationPrompts = prompts;
    else protectedData.translationPrompts = raw.translationPrompts;
  }
  if (raw.dictionary !== undefined) {
    const dictionary = restore(
      () => decodeDictionarySettings(raw.dictionary),
      null,
    );
    if (dictionary) settings.dictionary = dictionary;
    else protectedData.dictionary = raw.dictionary;
  }
  if (raw.sentencePrompts !== undefined) {
    const sentencePrompts = restore(
      () => decodeSentencePrompts(raw.sentencePrompts),
      null,
    );
    if (sentencePrompts) settings.sentencePrompts = sentencePrompts;
    else protectedData.sentencePrompts = raw.sentencePrompts;
  }
  return { settings, protectedData };
}

export function defaultSettings(): AppSettings {
  return {
    appearance: { ...defaultAppearance },
    general: { ...defaultGeneral },
    updater: { ...defaultUpdater },
    shortcuts: defaultShortcuts(),
    speechProvider: defaultSpeechProvider,
    translationPrompts: { ...defaultTranslationPrompts, custom: [] },
    dictionary: { ...defaultDictionarySettings, custom: [] },
    sentencePrompts: { ...defaultSentencePrompts, custom: [] },
    profiles: [],
    utilityModel: null,
  };
}

export function encodeSettings(
  settings: AppSettings,
  protectedData: ProtectedData,
): string {
  const {
    appearance,
    general,
    shortcuts,
    speechProvider,
    translationPrompts,
    dictionary,
    sentencePrompts,
    profiles,
  } = settings;
  return JSON.stringify({
    settings: {
      appearance,
      general,
      updater: settings.updater,
      // `global` 由默认表推导，不写入存储。
      shortcuts: shortcuts.map(({ id, keystroke, enabled }) => ({
        id,
        keystroke,
        enabled,
      })),
      speechProvider,
      utilityModel: settings.utilityModel,
      translationPrompts:
        'translationPrompts' in protectedData
          ? protectedData.translationPrompts
          : translationPrompts,
      dictionary:
        'dictionary' in protectedData ? protectedData.dictionary : dictionary,
      sentencePrompts:
        'sentencePrompts' in protectedData
          ? protectedData.sentencePrompts
          : sentencePrompts,
    },
    profiles: 'profiles' in protectedData ? protectedData.profiles : profiles,
  });
}
