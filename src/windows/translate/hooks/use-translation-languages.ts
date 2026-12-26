import { computed, linkedSignal } from 'nsh';

import type { LanguageCode } from '../../../feature/language/catalog';
import { Settings } from '../../../feature/settings';
import {
  defaultGeneral,
  resolveAutomaticTarget,
} from '../../../feature/settings/general/config';
import type { TranslationSubmission } from '../translate-window-store';
import { useLanguageDetection } from './use-language-detection';

export function useTranslationLanguages() {
  const detection = useLanguageDetection();
  const general = () => Settings.current()?.general ?? defaultGeneral;
  // 只在默认语种变化时重置选择。自动推断和外部请求只改变显示值。
  const defaultTarget = computed(() => general().defaultTargetLanguage);
  const target = linkedSignal(() => ({
    value: defaultTarget(),
    manual: false,
  }));

  function prepare(request: TranslationSubmission) {
    if (request.automaticLanguages || request.target) {
      target.set({ value: request.target ?? defaultTarget(), manual: false });
    }
  }

  function resolveTarget(from: LanguageCode | null) {
    const selected = target();
    if (selected.manual) return selected.value;
    const to = resolveAutomaticTarget(from, general());
    if (to !== selected.value) target.set({ value: to, manual: false });
    return to;
  }

  return {
    detected: () => detection.detected(),
    schedule: detection.schedule,
    detect: detection.detect,
    target: () => target().value,
    selectTarget(value: LanguageCode) {
      target.set({ value, manual: true });
    },
    prepare,
    resolveTarget,
  };
}
