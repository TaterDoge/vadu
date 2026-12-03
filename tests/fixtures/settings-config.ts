export const defaultAppearance = {
  mode: 'system',
  accent: 'neutral',
  style: 'nova',
};

export const defaultGeneral = {
  translatePosition: 'center',
  selectionTranslation: false,
  selectionExcludedLanguage: 'zh-Hans',
  selectionMinLength: 0,
  selectionClickOnly: false,
  selectionShortcutPrefill: true,
};

export const defaultShortcuts = [
  { id: 'toggle-translate', keystroke: null, enabled: true },
  { id: 'open-settings', keystroke: 'mod+,', enabled: true },
  { id: 'pin-translate', keystroke: 'mod+p', enabled: true },
];

export function settingsDocument(shortcuts: unknown[] = defaultShortcuts) {
  return {
    settings: {
      shortcuts,
      appearance: defaultAppearance,
      general: defaultGeneral,
      speechProvider: 'youdao',
    },
    profiles: [],
  };
}
