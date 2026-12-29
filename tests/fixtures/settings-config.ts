export const defaultAppearance = {
  mode: 'system',
  accent: 'neutral',
  style: 'apple',
};

export const defaultGeneral = {
  translatePosition: 'center',
  selectionTranslation: true,
  selectionExcludedLanguage: 'en',
  selectionMinLength: 0,
  selectionClickOnly: false,
  selectionShortcutPrefill: true,
  thinkingStrategy: 'auto',
  showDockIcon: true,
  onboardingPending: false,
  defaultTargetLanguage: 'en',
  secondTargetLanguage: 'en',
};

/** 已保存的快捷键文档：不含运行时推导的 `global`。 */
export const defaultShortcuts = [
  { id: 'toggle-translate', keystroke: null, enabled: true },
  { id: 'open-settings', keystroke: 'mod+,', enabled: true },
  { id: 'pin-translate', keystroke: 'mod+p', enabled: true },
  { id: 'copy-translation', keystroke: 'mod+c', enabled: true },
  { id: 'ocr-translate', keystroke: null, enabled: true },
  { id: 'ocr-copy', keystroke: null, enabled: true },
];

/** 只有三个动作的列表：不符合当前结构，用于构造不支持的配置。 */
export const incompleteShortcuts = [
  { id: 'toggle-translate', keystroke: 'alt+m' },
  { id: 'open-settings', keystroke: 'mod+,' },
  { id: 'pin-translate', keystroke: 'mod+p' },
];

export const defaultTranslationPrompts = {
  activeId: 'standard',
  custom: [],
};

export const defaultDictionarySettings = {
  automatic: true,
  activeId: 'dictionary-daily',
  custom: [],
};

export const defaultSentencePrompts = {
  activeId: 'sentence-analysis',
  custom: [],
};

export function settingsDocument(shortcuts: unknown[] = defaultShortcuts) {
  return {
    settings: {
      shortcuts,
      appearance: defaultAppearance,
      general: defaultGeneral,
      updater: {
        autoCheck: true,
        intervalMinutes: 360,
        autoDownload: true,
        skippedVersion: '',
      },
      speechProvider: 'youdao',
      utilityModel: null,
      translationPrompts: defaultTranslationPrompts,
      dictionary: defaultDictionarySettings,
      sentencePrompts: defaultSentencePrompts,
    },
    profiles: [],
  };
}

/** 全新配置首次落盘后带待引导标记，用于首次启动的期望值。 */
export function freshSettingsDocument(shortcuts: unknown[] = defaultShortcuts) {
  const document = settingsDocument(shortcuts);
  document.settings.general = {
    ...document.settings.general,
    onboardingPending: true,
  };
  return document;
}
