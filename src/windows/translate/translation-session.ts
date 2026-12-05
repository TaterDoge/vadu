import { randomUUID } from 'crypto';

import { batch, signal } from 'nsh';

import { Translation } from '../../api/translation-task';
import { providerConnectionsSupported } from '../../feature/settings';
import type { ProviderProfile } from '../../feature/settings/providers/config';
import type { LanguageCode } from '../../languages';

export function createTranslationSession(initialProfile: ProviderProfile) {
  const profile = signal(initialProfile);
  const selectedModel = signal<string | null>(null);
  // 会话会跨设置同步 effect 的重跑复用，直接读取信号以免保留旧值。
  const model = () => selectedModel() ?? profile().model[0];
  const unavailable = () => {
    if (!providerConnectionsSupported) return '当前平台不支持服务商连接。';
    if (profile().protocol !== 'chat-completions')
      return '该 API 协议尚未接入。';
    return model() ? '' : '请在设置中为此服务商保存模型。';
  };
  const language = signal<LanguageCode | null>(null);
  const requestId = signal<string | null>(null);
  const result = signal('');
  const error = signal('');
  const cancelled = signal(false);
  const open = signal(false);

  function reset() {
    cancel();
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
    if (
      next.model[0] !== before.model[0] ||
      !next.model.includes(selectedModel() ?? '')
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

  function selectModel(value: string | null) {
    if (!value || value === model() || !profile().model.includes(value)) return;
    batch(() => {
      reset();
      selectedModel.set(value);
    });
  }

  function submit(
    source: LanguageCode | 'auto',
    target: LanguageCode,
    text: string,
    preserveLayout = false,
  ) {
    const chosen = model();
    if (!chosen || unavailable()) return;
    const id = randomUUID();
    reset();
    language.set(target);
    requestId.set(id);
    try {
      const failure = Translation.start(
        {
          requestId: id,
          profileId: profile().id,
          model: chosen,
          source,
          target,
          text,
          preserveLayout,
        },
        (event) => {
          if (event.requestId !== requestId()) return;
          if (event.type === 'delta') {
            result.set(result() + event.text);
            return;
          }
          batch(() => {
            requestId.set(null);
            if (event.type === 'done') result.set(event.text);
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
    language,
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
