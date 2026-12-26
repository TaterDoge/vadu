import { cleanup, signal } from 'nsh';

import type { LanguageCode } from '../../../feature/language/catalog';
import { detectLanguage } from '../../../feature/language/detection';

export function useLanguageDetection() {
  // undefined 表示尚未识别，null 表示已识别但没有可用语种。
  const detected = signal<LanguageCode | null | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));

  function schedule(text: string) {
    clearTimeout(timer);
    detected.set(undefined);
    if (text.trim())
      timer = setTimeout(() => detected.set(detectLanguage(text)), 200);
  }

  // 回车可能早于延迟识别，提交前同步补齐并缓存结果。
  function detect(text: string) {
    clearTimeout(timer);
    const cached = detected();
    if (cached !== undefined) return cached;
    const language = detectLanguage(text);
    detected.set(language);
    return language;
  }

  return { detected, schedule, detect };
}
