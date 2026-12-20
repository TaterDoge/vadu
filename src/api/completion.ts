import { Llm, type Prompt } from 'vadu-llm';

import type { savedConnection } from './connection';
import { withProviderFetch } from './request';

type Profile = Awaited<ReturnType<typeof savedConnection>>;
type Message = Pick<Prompt, 'model' | 'text' | 'preamble' | 'outputSchema'>;

// 原生模块通过增量回调区分流式生成与模型连通性检查。
export function completeModel(
  profile: Profile,
  message: Message,
  signal?: AbortSignal,
  emit?: (delta: string) => void,
) {
  const { headers, temperature, providerOptions } = profile;
  const onDelta = emit
    ? (delta: string) => {
        signal?.throwIfAborted();
        emit(delta);
      }
    : null;
  return withProviderFetch(
    headers,
    signal,
    (open, read) =>
      Llm.complete(
        profile,
        { ...message, temperature, providerOptions },
        open,
        read,
        onDelta,
      ),
    !emit ? 'json' : message.outputSchema ? 'schema-stream' : 'stream',
  );
}
