import { locale, localeSettings } from 'nsh';

import { hasFields } from '../../../lib/utils/record';
import { isLanguage, type LanguageCode } from '../../language/catalog';
import { detectableLanguages } from '../../language/detection';
import { decodeOption, invalidConfig } from '../validation';

export const translatePositions = [
  { value: 'center', label: '屏幕居中' },
  { value: 'pointer', label: '鼠标位置' },
] as const;

export const maxSelectionMinLength = 50;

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
  thinkingStrategy: 'auto' | 'default';
  showDockIcon: boolean;
  onboardingPending: boolean;
  defaultTargetLanguage: LanguageCode;
  secondTargetLanguage: LanguageCode;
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
  thinkingStrategy: 'auto',
  showDockIcon: true,
  onboardingPending: false,
  defaultTargetLanguage,
  secondTargetLanguage: 'en',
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
    thinkingStrategy,
    showDockIcon,
    onboardingPending,
    defaultTargetLanguage,
    secondTargetLanguage,
  } = value;
  if (
    typeof selectionTranslation !== 'boolean' ||
    typeof selectionClickOnly !== 'boolean' ||
    typeof selectionShortcutPrefill !== 'boolean' ||
    (thinkingStrategy !== 'auto' && thinkingStrategy !== 'default') ||
    typeof showDockIcon !== 'boolean' ||
    typeof onboardingPending !== 'boolean' ||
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
    thinkingStrategy,
    showDockIcon,
    onboardingPending,
    defaultTargetLanguage,
    secondTargetLanguage,
    translatePosition: decodeOption(
      translatePosition,
      translatePositions,
      '通用配置含有不支持的选项。',
    ),
  };
}
