import { detectableLanguages } from '../../../language-detection';
import { isLanguage, type LanguageCode } from '../../../languages';
import { decodeOption, invalidConfig, isRecord } from '../validation';

export const translatePositions = [
  { value: 'center', label: '屏幕居中' },
  { value: 'pointer', label: '鼠标位置' },
] as const;

export const maxSelectionMinLength = 50;

export type GeneralSettings = {
  translatePosition: (typeof translatePositions)[number]['value'];
  selectionTranslation: boolean;
  selectionExcludedLanguage: LanguageCode | null;
  selectionMinLength: number;
  selectionClickOnly: boolean;
  selectionShortcutPrefill: boolean;
};

export const defaultGeneral: GeneralSettings = {
  translatePosition: 'center',
  selectionTranslation: false,
  selectionExcludedLanguage: 'zh-Hans',
  selectionMinLength: 0,
  selectionClickOnly: false,
  selectionShortcutPrefill: true,
};

export function decodeGeneral(value: unknown): GeneralSettings {
  if (
    !isRecord(value) ||
    !Object.hasOwn(value, 'translatePosition') ||
    Object.keys(value).some((key) => !Object.hasOwn(defaultGeneral, key))
  ) {
    throw invalidConfig();
  }
  const {
    selectionTranslation,
    selectionExcludedLanguage,
    selectionMinLength,
    selectionClickOnly,
    selectionShortcutPrefill,
  } = { ...defaultGeneral, ...value };
  if (
    typeof selectionTranslation !== 'boolean' ||
    typeof selectionClickOnly !== 'boolean' ||
    typeof selectionShortcutPrefill !== 'boolean' ||
    (selectionExcludedLanguage !== null &&
      (typeof selectionExcludedLanguage !== 'string' ||
        !isLanguage(selectionExcludedLanguage) ||
        !detectableLanguages.includes(selectionExcludedLanguage))) ||
    typeof selectionMinLength !== 'number' ||
    !Number.isInteger(selectionMinLength) ||
    selectionMinLength < 0 ||
    selectionMinLength > maxSelectionMinLength
  ) {
    throw invalidConfig();
  }
  return {
    selectionTranslation,
    selectionExcludedLanguage,
    selectionMinLength,
    selectionClickOnly,
    selectionShortcutPrefill,
    translatePosition: decodeOption(
      value.translatePosition,
      translatePositions,
      '通用配置含有不支持的选项，原配置已保留。',
    ),
  };
}
