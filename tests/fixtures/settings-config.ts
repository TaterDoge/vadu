export const defaultAppearance = {
  mode: 'system',
  accent: 'neutral',
  style: 'nsh-gallery',
};

export const defaultGeneral = {
  translatePosition: 'center',
  selectionTranslation: true,
  selectionExcludedLanguage: 'zh-Hans',
  selectionMinLength: 0,
  selectionClickOnly: false,
  selectionShortcutPrefill: true,
  defaultTargetLanguage: 'en',
  secondTargetLanguage: 'en',
};

/** 已保存的快捷键文档：不含运行时推导的 `global`。 */
export const defaultShortcuts = [
  { id: 'toggle-translate', keystroke: null, enabled: true },
  { id: 'open-settings', keystroke: 'mod+,', enabled: true },
  { id: 'pin-translate', keystroke: 'mod+p', enabled: true },
  { id: 'ocr-translate', keystroke: null, enabled: true },
  { id: 'ocr-copy', keystroke: null, enabled: true },
];

/** 只有三个动作的列表：不符合当前结构，用于构造不支持的配置。 */
export const incompleteShortcuts = [
  { id: 'toggle-translate', keystroke: 'alt+m' },
  { id: 'open-settings', keystroke: 'mod+,' },
  { id: 'pin-translate', keystroke: 'mod+p' },
];

export const defaultOcr = {
  preserveLayout: true,
};

export const defaultTranslationPrompts = {
  activeId: 'standard',
  custom: [],
};

export function settingsDocument(shortcuts: unknown[] = defaultShortcuts) {
  return {
    settings: {
      shortcuts,
      appearance: defaultAppearance,
      general: defaultGeneral,
      speechProvider: 'youdao',
      ocr: defaultOcr,
      translationPrompts: defaultTranslationPrompts,
    },
    profiles: [],
  };
}
