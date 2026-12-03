import { LanguageDetection } from 'vadu-language';

import { isLanguage, type LanguageCode } from './languages';

export const detectableLanguages =
  LanguageDetection.supportedLanguages().filter(isLanguage);

/**
 * 交给 lingua 识别；没有可用结果时返回 null。
 * shortcut: lingua 暂不分简繁，中文先按简体处理，等上游支持后再拆。
 */
export function detectLanguage(text: string): LanguageCode | null {
  const code = LanguageDetection.detect(text);
  return code !== null && isLanguage(code) ? code : null;
}
