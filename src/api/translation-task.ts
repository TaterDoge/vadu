import { SettingsError } from '../feature/settings';
import { isLanguage } from '../languages';
import { ProviderRequestError } from './request';
import { streamTranslation, type TranslationRequest } from './translation';

type TranslateInput = {
  requestId: string;
  profileId: string;
  model: string;
  text: string;
  source?: string;
  target: string;
  preserveLayout?: boolean;
};

type ApiError = Pick<ProviderRequestError, 'code' | 'message' | 'retryable'>;

type TranslateEvent = { requestId: string } & (
  | { type: 'delta' | 'done'; text: string }
  | { type: 'error'; error: ApiError }
  | { type: 'cancelled' }
);

const requests = new Map<string, AbortController>();

function start(
  input: TranslateInput,
  onEvent: (event: TranslateEvent) => void,
): ApiError | null {
  const {
    requestId,
    profileId,
    model,
    text,
    source = 'auto',
    target,
    preserveLayout = false,
  } = input;
  if (!isLanguage(target)) {
    return new ProviderRequestError(
      'UNSUPPORTED_LANGUAGE',
      '请选择支持的目标语言。',
    );
  }
  if (source !== 'auto' && !isLanguage(source)) {
    return new ProviderRequestError(
      'UNSUPPORTED_LANGUAGE',
      '请选择支持的源语言。',
    );
  }
  if (!text.trim() || text.length > 100_000 || [...text].length > 50_000) {
    return new ProviderRequestError(
      'INVALID_CONFIG',
      '请输入原文，最多 50,000 字符。',
    );
  }
  if (
    !requestId ||
    requestId.length > 64 ||
    new TextEncoder().encode(requestId).length > 64
  ) {
    return new ProviderRequestError('INVALID_CONFIG', '翻译请求 ID 无效。');
  }
  if (requests.has(requestId)) {
    return new ProviderRequestError('INVALID_CONFIG', '翻译请求 ID 已在使用。');
  }

  const controller = new AbortController();
  requests.set(requestId, controller);
  // 终态回调抛错时，请求也已离开登记表。
  void runTranslation(
    requestId,
    { profileId, model, text, source, target, preserveLayout },
    controller.signal,
    onEvent,
  ).catch(() => {});
  return null;
}

async function runTranslation(
  requestId: string,
  request: TranslationRequest,
  signal: AbortSignal,
  onEvent: (event: TranslateEvent) => void,
) {
  let translated = '';
  let terminal: TranslateEvent;
  try {
    await streamTranslation(request, signal, (delta) => {
      translated += delta;
      onEvent({ requestId, type: 'delta', text: delta });
    });
    terminal = { requestId, type: 'done', text: translated };
  } catch (cause) {
    terminal = { requestId, type: 'error', error: translationError(cause) };
  }
  requests.delete(requestId);
  onEvent(signal.aborted ? { requestId, type: 'cancelled' } : terminal);
}

function translationError(cause: unknown): ApiError {
  if (cause instanceof ProviderRequestError) return cause;
  if (cause instanceof SettingsError)
    return new ProviderRequestError(cause.code, cause.message);
  return new ProviderRequestError('INTERNAL', '无法完成翻译，请重试。');
}

function cancel(requestId: string) {
  requests.get(requestId)?.abort();
}

export const Translation = { start, cancel };
