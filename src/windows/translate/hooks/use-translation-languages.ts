import { computed, linkedSignal } from 'nsh';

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
  // 只在默认语种变化时重置选择。自动推断和外部请求只改变显示值。
  const defaultTarget = computed(() => general().defaultTargetLanguage);
  const target = linkedSignal(() => ({
    value: defaultTarget(),
    manual: false,
  }));

  function prepare(request: TranslationSubmission) {
    if (request.automaticLanguages) detection.select('auto');
    if (request.automaticLanguages || request.target) {
      target.set({ value: request.target ?? defaultTarget(), manual: false });
    }
  }

  function resolveSource() {
    const selected = detection.sourceLanguage();
    return selected === 'auto' ? detection.detect(source()) : selected;
  }

  function resolve(override: LanguageCode | undefined) {
    const from = resolveSource();
    const selected = target();
    const to =
      override ??
      (selected.manual
        ? selected.value
        : resolveAutomaticTarget(from, general()));
    if (to !== selected.value) target.set({ value: to, manual: false });
    return { source: from ?? ('auto' as const), target: to };
  }

  return {
    source: () => detection.sourceLanguage(),
    sourceItems: detection.items,
    detected: detection.resolved,
    schedule: detection.schedule,
    selectSource: detection.select,
    target: () => target().value,
    selectTarget(value: LanguageCode) {
      target.set({ value, manual: true });
    },
    prepare,
    resolve,
    resolveSource,
  };
}
