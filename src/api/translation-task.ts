import { createAutomaticParser } from '../feature/dictionary/automatic';
import {
  createDictionaryParser,
  type DictionaryEntry,
} from '../feature/dictionary/entry';
import { isLanguage } from '../feature/language/catalog';
import { SettingsError } from '../feature/settings';
import { exceedsCodePointLimit } from '../lib/utils/text-length';
import { ProviderRequestError } from './request';
import { streamTranslation, type TranslationRequest } from './translation';

type TranslateInput = {
  action?: TranslationRequest['action'];
  dictionaryPrompt?: TranslationRequest['dictionaryPrompt'];
  requestId: string;
  profileId: string;
  model: string;
  text: string;
  source?: string;
  target: string;
};

type ApiError = Pick<ProviderRequestError, 'code' | 'message' | 'retryable'>;

type TranslateEvent = { requestId: string } & (
  | { type: 'delta'; text: string }
  | { type: 'dictionary'; entry: Partial<DictionaryEntry> }
  | { type: 'done'; text: string; entry?: DictionaryEntry }
  | { type: 'error'; error: ApiError }
  | { type: 'cancelled' }
);

const requests = new Map<string, AbortController>();

export function isValidTranslationText(text: string) {
  return !!text.trim() && !exceedsCodePointLimit(text, 50_000);
}

function start(
  input: TranslateInput,
  onEvent: (event: TranslateEvent) => void,
): ApiError | null {
  const { requestId, profileId, model, text, source = 'auto', target } = input;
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
  if (!isValidTranslationText(text)) {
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
    {
      action: input.action ?? 'translate',
      dictionaryPrompt: input.dictionaryPrompt,
      profileId,
      model,
      text,
      source,
      target,
    },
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
  let terminal: TranslateEvent;
  try {
    const result = await streamResult(request, signal, (value) => {
      if (typeof value === 'string')
        onEvent({ requestId, type: 'delta', text: value });
      else onEvent({ requestId, type: 'dictionary', entry: value });
    });
    terminal =
      typeof result === 'string'
        ? { requestId, type: 'done', text: result }
        : { requestId, type: 'done', text: result.translation, entry: result };
  } catch (cause) {
    terminal = { requestId, type: 'error', error: translationError(cause) };
  }
  requests.delete(requestId);
  onEvent(signal.aborted ? { requestId, type: 'cancelled' } : terminal);
}

async function streamResult(
  request: TranslationRequest,
  signal: AbortSignal,
  emit: (value: string | Partial<DictionaryEntry>) => void,
) {
  if (request.action === 'translate') {
    let text = '';
    await streamTranslation(request, signal, (delta) => {
      text += delta;
      emit(delta);
    });
    return text;
  }
  const parser =
    request.action === 'auto'
      ? createAutomaticParser()
      : createDictionaryParser();
  // 增量回调抛出的错误经过原生桥接会丢失类型，只在本地保留格式错误标记。
  let invalid = false;
  try {
    await streamTranslation(request, signal, (delta) => {
      let snapshot;
      try {
        snapshot = parser.push(delta);
      } catch (cause) {
        invalid = true;
        throw cause;
      }
      if (snapshot) emit(snapshot);
    });
    invalid = true;
    return parser.finish();
  } catch (cause) {
    if (!invalid) throw cause;
    throw new ProviderRequestError(
      'INVALID_RESPONSE',
      request.action === 'auto'
        ? '模型返回的内容不完整或格式有误，请重新生成。'
        : '词典内容不完整或格式有误，请重新生成。',
    );
  }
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
