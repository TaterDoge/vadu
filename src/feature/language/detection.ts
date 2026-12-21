import { LanguageDetection } from 'vadu-language';

import { isLanguage, type LanguageCode } from './catalog';

export const detectableLanguages =
  LanguageDetection.supportedLanguages().filter(isLanguage);

// 本地识别在各平台使用同一组语种，自动模式下简繁中文统一返回 zh-Hans。
export function detectLanguage(text: string): LanguageCode | null {
  const code = LanguageDetection.detect(text);
  return code !== null && isLanguage(code) ? code : null;
}
