import { effect, signal } from 'nsh';

import type { LanguageCode } from '../../../feature/language/catalog';
import { Settings } from '../../../feature/settings';
import {
  defaultGeneral,
  resolveAutomaticTarget,
} from '../../../feature/settings/general/config';
import type { TranslationSubmission } from '../translate-window-store';
import { useLanguageDetection } from './use-language-detection';

export function useTranslationLanguages(source: () => string) {
  const detection = useLanguageDetection(source);
  const general = () => Settings.current()?.general ?? defaultGeneral;
  const target = signal<LanguageCode>(general().defaultTargetLanguage);
  // 自动推断和外部请求只改变显示值，下一次手动提交仍重新解析。
  let manualTarget: LanguageCode | undefined;
  let defaultTarget = general().defaultTargetLanguage;

  effect(() => {
    const next = general().defaultTargetLanguage;
    if (next === defaultTarget) return;
    defaultTarget = next;
    manualTarget = undefined;
    target.set(next);
  });

  function prepare(request: TranslationSubmission) {
    if (request.automaticLanguages) detection.select('auto');
    if (request.automaticLanguages || request.target) {
      manualTarget = undefined;
      target.set(request.target ?? defaultTarget);
    }
  }

  function resolveSource() {
    const selected = detection.sourceLanguage();
    return selected === 'auto' ? detection.detect(source()) : selected;
  }

  function resolve(override: LanguageCode | undefined) {
    const from = resolveSource();
    const to =
      override ?? manualTarget ?? resolveAutomaticTarget(from, general());
    target.set(to);
    return { source: from ?? ('auto' as const), target: to };
  }

  return {
    source: () => detection.sourceLanguage(),
    sourceItems: detection.items,
    detected: detection.resolved,
    schedule: detection.schedule,
    selectSource: detection.select,
    target: () => target(),
    selectTarget(value: LanguageCode) {
      manualTarget = value;
      target.set(value);
    },
    prepare,
    resolve,
    resolveSource,
  };
}
