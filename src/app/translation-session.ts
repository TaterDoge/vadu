import { randomUUID } from 'crypto';

import { batch, signal } from 'nsh';

import { createSentenceTask } from '../api/sentence';
import type { TranslationRequest } from '../api/translation';
import { Translation } from '../api/translation-task';
import type { DictionaryEntry } from '../feature/dictionary/entry';
import type { LanguageCode } from '../feature/language/catalog';
import { detectLanguage } from '../feature/language/detection';
import type { ProviderProfile } from '../feature/settings/providers/config';
import { thinkingForModel } from '../feature/settings/providers/thinking';

export type TranslationInput = Pick<
  TranslationRequest,
  'action' | 'dictionaryPrompt' | 'source' | 'target' | 'text'
> & { speechLanguage?: LanguageCode };

export function createTranslationSession(
  initialProfile: ProviderProfile,
  initialModel?: string,
) {
  const profile = signal(initialProfile);
  const selectedModel = signal<string | null>(
    initialModel && initialProfile.model.includes(initialModel)
      ? initialModel
      : null,
  );
  // 会话会跨设置同步 effect 的重跑复用，直接读取信号以免保留旧值。
  const model = () => selectedModel() ?? profile().model[0];
  const unavailable = () => (model() ? '' : '请在设置中为此服务商保存模型。');
  const input = signal<TranslationInput | null>(null);
  const entry = signal<Partial<DictionaryEntry> | null>(null);
  const dictionary = () => input()?.action === 'dictionary' || entry() !== null;
  const sourceLanguage = signal<LanguageCode | undefined>(undefined);
  const requestId = signal<string | null>(null);
  const waiting = signal<(() => void) | null>(null);
  const result = signal('');
  const error = signal('');
  const cancelled = signal(false);
  const open = signal(false);
  const sentence = createSentenceTask();
  const showAnalysis = signal(false);

  function analyze() {
    const submitted = input();
    const chosen = model();
    if (!submitted || !chosen || dictionary() || requestId() || !result())
      return;
    showAnalysis.set(true);
    sentence.start({
      profileId: profile().id,
      model: chosen,
      text: submitted.text,
      source: submitted.source,
      target: submitted.target,
    });
  }

  function reset() {
    cancel();
    input.set(null);
    entry.set(null);
    sourceLanguage.set(undefined);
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
    const connectionChanged =
      next.baseUrl !== before.baseUrl || next.protocol !== before.protocol;
    const optionsChanged =
      thinkingForModel(next.modelThinking, model()) !==
        thinkingForModel(before.modelThinking, model()) ||
      next.headers !== before.headers ||
      next.providerOptions !== before.providerOptions ||
      next.temperature !== before.temperature;
    // 这里只同步同一 ID 且仍参与翻译的服务商。保存无关设置也会重新解码模型数组。
    if (
      !connectionChanged &&
      !optionsChanged &&
      next.name === before.name &&
      next.model.length === before.model.length &&
      next.model.every((value, index) => value === before.model[index])
    )
      return;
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
      connectionChanged ||
      model() !== previousModel ||
      (waiting() && optionsChanged)
    ) {
      reset();
    }
  }

  function selectModel(value: string | null, resubmit: () => void) {
    if (!value || value === model() || !profile().model.includes(value)) return;
    batch(() => {
      const rerun = result() || dictionary() || waiting() || cancelled();
      selectedModel.set(value);
      reset();
      if (rerun) resubmit();
    });
  }

  function begin(next: TranslationInput) {
    reset();
    input.set(next);
    open.set(true);
  }

  function waitForClassification(next: TranslationInput, remove: () => void) {
    begin(next);
    waiting.set(remove);
  }

  function submit(next: TranslationInput) {
    const { source, target, text, action } = next;
    const chosen = model();
    if (!chosen) return;
    let exampleLanguage: LanguageCode | null | undefined;
    function updateEntry(value: Partial<DictionaryEntry>) {
      if (value.example && exampleLanguage === undefined) {
        exampleLanguage = detectLanguage(value.example);
        if (source === 'auto' && exampleLanguage)
          sourceLanguage.set(exampleLanguage);
      }
      // 中日同形词可能生成日语例句，连同对应的例句译文一起隐藏。
      if (
        (source === 'zh-Hans' || source === 'zh-Hant') &&
        exampleLanguage === 'ja'
      ) {
        entry.set({ ...value, example: '', exampleTranslation: '' });
        return;
      }
      entry.set(value);
    }

    const id = randomUUID();
    begin(next);
    sourceLanguage.set(source === 'auto' ? next.speechLanguage : source);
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
            updateEntry(event.entry);
            return;
          }
          batch(() => {
            requestId.set(null);
            if (event.type === 'done') {
              if (event.entry) updateEntry(event.entry);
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
    sentence.reset();
    showAnalysis.set(false);
    const remove = waiting();
    if (remove) {
      waiting.set(null);
      cancelled.set(true);
      remove();
      return;
    }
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
    entry: () => entry() ?? {},
    sourceLanguage,
    language: () => input()?.target,
    waitForClassification,
    classifying: () => waiting() !== null,
    pending: () => waiting() !== null || requestId() !== null,
    result,
    copyText: () => (dictionary() ? (entry()?.translation ?? '') : result()),
    sentence,
    showAnalysis,
    analyze,
    error,
    cancelled,
    open,
    clear,
    submit,
    cancel,
  };
}

export type TranslationSession = ReturnType<typeof createTranslationSession>;
