import { locale, localeSettings, platform } from 'nsh';

import { hasFields } from '../../../lib/utils/record';
import { isLanguage, type LanguageCode } from '../../language/catalog';
import { detectableLanguages } from '../../language/detection';
import { decodeOption, invalidConfig } from '../validation';

export const translatePositions = [
  { value: 'center', label: '屏幕居中' },
  { value: 'pointer', label: '鼠标位置' },
] as const;

export const maxSelectionMinLength = 50;

export const visionOcrSupported = platform.os === 'macos';

export const ocrEngines = [
  { value: 'vision', title: 'macOS Vision' },
  { value: 'rusto', title: 'PP-OCRv6 Tiny' },
] as const;

export type OcrEngine = (typeof ocrEngines)[number]['value'];

export const defaultOcrEngine: OcrEngine = visionOcrSupported
  ? 'vision'
  : 'rusto';

export function languageCodeFromLocale(value: string): LanguageCode {
  const parts = value.replaceAll('_', '-').split('-');
  const language = parts[0]?.toLowerCase();
  if (language === 'zh') {
    const script = parts
      .slice(1)
      .find((part) => part.length === 4)
      ?.toLowerCase();
    const region = parts
      .slice(1)
      .find((part) => /^[A-Za-z]{2}$/.test(part))
      ?.toUpperCase();
    return script === 'hant' || ['HK', 'MO', 'TW'].includes(region ?? '')
      ? 'zh-Hant'
      : 'zh-Hans';
  }
  return language && isLanguage(language) ? language : 'en';
}

function systemTargetLanguage(): LanguageCode {
  return languageCodeFromLocale(localeSettings().languages[0] ?? locale());
}

export type GeneralSettings = {
  translatePosition: (typeof translatePositions)[number]['value'];
  selectionTranslation: boolean;
  selectionExcludedLanguage: LanguageCode | null;
  selectionMinLength: number;
  selectionClickOnly: boolean;
  selectionShortcutPrefill: boolean;
  defaultTargetLanguage: LanguageCode;
  secondTargetLanguage: LanguageCode;
  ocrEngine: OcrEngine;
};

export function excludedLanguageForTarget(
  target: LanguageCode,
): LanguageCode | null {
  return detectableLanguages.includes(target) ? target : null;
}

const defaultTargetLanguage = systemTargetLanguage();

export const defaultGeneral: GeneralSettings = {
  translatePosition: 'center',
  selectionTranslation: true,
  selectionExcludedLanguage: excludedLanguageForTarget(defaultTargetLanguage),
  selectionMinLength: 0,
  selectionClickOnly: false,
  selectionShortcutPrefill: true,
  defaultTargetLanguage,
  secondTargetLanguage: 'en',
  ocrEngine: defaultOcrEngine,
};

export function resolveAutomaticTarget(
  source: LanguageCode | null,
  general: GeneralSettings,
): LanguageCode {
  return source === general.defaultTargetLanguage
    ? general.secondTargetLanguage
    : general.defaultTargetLanguage;
}

export function decodeGeneral(value: unknown): GeneralSettings {
  if (!hasFields(value, Object.keys(defaultGeneral))) throw invalidConfig();
  const {
    translatePosition,
    selectionTranslation,
    selectionExcludedLanguage,
    selectionMinLength,
    selectionClickOnly,
    selectionShortcutPrefill,
    defaultTargetLanguage,
    secondTargetLanguage,
    ocrEngine,
  } = value;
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
    selectionMinLength > maxSelectionMinLength ||
    typeof defaultTargetLanguage !== 'string' ||
    !isLanguage(defaultTargetLanguage) ||
    typeof secondTargetLanguage !== 'string' ||
    !isLanguage(secondTargetLanguage)
  ) {
    throw invalidConfig();
  }
  return {
    selectionTranslation,
    selectionExcludedLanguage,
    selectionMinLength,
    selectionClickOnly,
    selectionShortcutPrefill,
    defaultTargetLanguage,
    secondTargetLanguage,
    ocrEngine: decodeOption(
      ocrEngine,
      ocrEngines,
      '通用配置含有不支持的 OCR 引擎。',
    ),
    translatePosition: decodeOption(
      translatePosition,
      translatePositions,
      '通用配置含有不支持的选项。',
    ),
  };
}
