import { batch, signal } from 'nsh';

import {
  isSentenceInput,
  type SentenceAnalysis,
} from '../feature/sentence/analysis';
import { createSentenceParser } from '../feature/sentence/stream';
import { SettingsError } from '../feature/settings';
import { ProviderRequestError } from './request';
import { type SentenceRequest, streamTranslation } from './translation';

type SentenceTiming = { firstText: number; firstMark: number; total: number };

async function analyze(
  input: Omit<SentenceRequest, 'action'>,
  signal: AbortSignal,
  publish: (result: SentenceAnalysis) => void,
) {
  if (!isSentenceInput(input.text))
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '请分析单行原句，长度不超过 1,200 个字符。',
    );
  const invalid = () =>
    new ProviderRequestError(
      'INVALID_RESPONSE',
      '句法标注不完整或无法匹配原句，请重新分析。',
    );
  const started = performance.now();
  const elapsed = () => performance.now() - started;
  let firstText: number | undefined;
  let firstMark: number | undefined;
  const parser = createSentenceParser(input.text);
  let malformed = false;
  try {
    await streamTranslation(
      { ...input, action: 'sentence' },
      signal,
      (delta) => {
        try {
          if (delta) firstText ??= elapsed();
          const preview = parser.push(delta);
          if (preview) {
            firstMark ??= elapsed();
            publish(preview);
          }
        } catch {
          malformed = true;
          throw invalid();
        }
      },
    );
  } catch (cause) {
    if (malformed) throw invalid();
    throw cause;
  }
  signal.throwIfAborted();
  try {
    const analysis = parser.finish();
    const total = elapsed();
    // 只给本次试用展示阶段耗时，不记录原文、模型响应或持久化日志。
    const timing = {
      firstText: firstText ?? total,
      firstMark: firstMark ?? total,
      total,
    };
    return { analysis, timing };
  } catch {
    throw invalid();
  }
}

export function createSentenceTask() {
  const pending = signal(false);
  const result = signal<SentenceAnalysis | null>(null);
  const error = signal('');
  const timing = signal<SentenceTiming | null>(null);
  let current: AbortController | undefined;
  let frame: number | undefined;

  function clearFrame() {
    cancelAnimationFrame(frame);
    frame = undefined;
  }

  function reset() {
    clearFrame();
    current?.abort();
    current = undefined;
    pending.set(false);
    result.set(null);
    error.set('');
    timing.set(null);
  }

  function start(input: Omit<SentenceRequest, 'action'>) {
    const request = new AbortController();
    batch(() => {
      reset();
      current = request;
      pending.set(true);
    });
    // 首条标注立即发布。其余同帧到达的完整行共用一次排版，结束时直接发布终态。
    let latest: SentenceAnalysis;
    void analyze(input, request.signal, (preview) => {
      if (current !== request) return;
      if (!result()) {
        result.set(preview);
        return;
      }
      latest = preview;
      frame ??= requestAnimationFrame(() => {
        if (current !== request) return;
        frame = undefined;
        result.set(latest);
      });
    }).then(
      (value) => finish(value.analysis, '', value.timing),
      (cause) =>
        finish(
          null,
          cause instanceof ProviderRequestError ||
            cause instanceof SettingsError
            ? cause.message
            : '无法分析原句，请重试。',
        ),
    );
    function finish(
      value: SentenceAnalysis | null,
      message: string,
      duration: SentenceTiming | null = null,
    ) {
      if (current !== request) return;
      clearFrame();
      current = undefined;
      batch(() => {
        result.set(value);
        error.set(message);
        timing.set(duration);
        pending.set(false);
      });
    }
  }
  return { start, reset, pending, result, error, timing };
}
