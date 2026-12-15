import { cleanup, computed, signal } from 'nsh';

import {
  getLanguage,
  type LanguageCode,
  languages,
} from '../../../feature/language/catalog';
import { detectLanguage } from '../../../feature/language/detection';

export function useLanguageDetection(source: () => string) {
  const sourceLanguage = signal<LanguageCode | 'auto'>('auto');
  // undefined 表示尚未识别，null 表示已识别但没有可用语种。
  const detectedLanguage = signal<LanguageCode | null | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));

  const resolved = () => {
    const selected = sourceLanguage();
    return selected === 'auto' ? (detectedLanguage() ?? undefined) : selected;
  };
  const items = computed(() => {
    const detected = detectedLanguage();
    return [
      {
        value: 'auto',
        title: detected ? `自动（${getLanguage(detected).title}）` : '自动检测',
      },
      ...languages,
    ];
  });

  // 文本变化后延迟识别，自动模式以外的选择不触发。
  function schedule(text: string) {
    clearTimeout(timer);
    detectedLanguage.set(undefined);
    timer =
      sourceLanguage() === 'auto' && text.trim()
        ? setTimeout(() => {
            detectedLanguage.set(detectLanguage(text));
          }, 200)
        : undefined;
  }

  // 翻译前同步识别，复用已缓存的结果。
  function detect(text: string) {
    clearTimeout(timer);
    timer = undefined;
    const cached = detectedLanguage();
    if (cached !== undefined) return cached;
    const detected = detectLanguage(text);
    detectedLanguage.set(detected);
    return detected;
  }

  function select(value: LanguageCode | 'auto') {
    if (value === sourceLanguage()) return;
    sourceLanguage.set(value);
    schedule(source());
  }

  return { sourceLanguage, resolved, items, schedule, detect, select };
}
