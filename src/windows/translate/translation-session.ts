import { randomUUID } from 'crypto';

import { batch, computed, signal } from 'nsh';

import type { TranslationRequest } from '../../api/translation';
import { Translation } from '../../api/translation-task';
import type { DictionaryEntry } from '../../feature/dictionary/entry';
import type { LanguageCode } from '../../feature/language/catalog';
import { detectLanguage } from '../../feature/language/detection';
import type { ProviderProfile } from '../../feature/settings/providers/config';

export type TranslationInput = Pick<
  TranslationRequest,
  'action' | 'dictionaryPrompt' | 'source' | 'target' | 'text'
> & { speechLanguage?: LanguageCode };

export function createTranslationSession(initialProfile: ProviderProfile) {
  const profile = signal(initialProfile);
  const selectedModel = signal<string | null>(null);
  // 会话会跨设置同步 effect 的重跑复用，直接读取信号以免保留旧值。
  const model = () => selectedModel() ?? profile().model[0];
  const unavailable = () => (model() ? '' : '请在设置中为此服务商保存模型。');
  const input = signal<TranslationInput | null>(null);
  const entry = signal<Partial<DictionaryEntry>>({});
  const dictionary = () => input()?.action === 'dictionary';
  const example = computed(() => entry().example);
  const sourceLanguage = computed(() => {
    const submitted = input();
    if (!submitted) return;
    if (submitted.source !== 'auto') return submitted.source;
    // 短词如 run 可能误判为德语，完整例句更适合判断朗读语种。
    const sentence = example();
    return (sentence && detectLanguage(sentence)) || submitted.speechLanguage;
  });
  const requestId = signal<string | null>(null);
  const result = signal('');
  const error = signal('');
  const cancelled = signal(false);
  const open = signal(false);

  function reset() {
    cancel();
    input.set(null);
    entry.set({});
    result.set('');
    error.set('');
    cancelled.set(false);
  }

  function clear() {
    reset();
    open.set(false);
  }

  function updateProfile(next: ProviderProfile) {
    const before = profile();
    const previousModel = model();
    profile.set(next);
    const selected = selectedModel();
    if (
      selected &&
      (next.model[0] !== before.model[0] || !next.model.includes(selected))
    ) {
      selectedModel.set(null);
    }
    if (
      next.baseUrl !== before.baseUrl ||
      next.protocol !== before.protocol ||
      model() !== previousModel
    ) {
      reset();
    }
  }

  function selectModel(
    value: string | null,
    currentInput: () => TranslationInput | undefined,
  ) {
    if (!value || value === model() || !profile().model.includes(value)) return;
    batch(() => {
      const next = result() || dictionary() ? currentInput() : undefined;
      selectedModel.set(value);
      if (next) submit(next);
      else reset();
    });
  }

  function submit(next: TranslationInput) {
    const { source, target, text, action } = next;
    const chosen = model();
    if (!chosen) return;
    const id = randomUUID();
    reset();
    input.set(next);
    requestId.set(id);
    try {
      const failure = Translation.start(
        {
          requestId: id,
          profileId: profile().id,
          model: chosen,
          action,
          dictionaryPrompt: next.dictionaryPrompt,
          source,
          target,
          text,
        },
        (event) => {
          if (event.requestId !== requestId()) return;
          if (event.type === 'delta') {
            result.set(result() + event.text);
            return;
          }
          if (event.type === 'dictionary') {
            entry.set(event.entry);
            return;
          }
          batch(() => {
            requestId.set(null);
            if (event.type === 'done') {
              if (event.entry) entry.set(event.entry);
              result.set(event.text);
            }
            if (event.type === 'error') error.set(event.error.message);
            if (event.type === 'cancelled') cancelled.set(true);
          });
        },
      );
      if (!failure) return;
      error.set(failure.message);
    } catch {
      error.set('无法启动翻译，请重试。');
    }
    requestId.set(null);
  }

  function cancel() {
    const id = requestId();
    if (!id) return;
    // 先撤销视图对该 ID 的订阅，再中止可能仍会返回事件的请求。
    requestId.set(null);
    cancelled.set(true);
    Translation.cancel(id);
  }

  return {
    profile,
    updateProfile,
    model,
    selectModel,
    unavailable,
    input,
    dictionary,
    entry,
    sourceLanguage,
    language: () => input()?.target,
    pending: () => requestId() !== null,
    result,
    error,
    cancelled,
    open,
    clear,
    submit,
    cancel,
  };
}

export type TranslationSession = ReturnType<typeof createTranslationSession>;
