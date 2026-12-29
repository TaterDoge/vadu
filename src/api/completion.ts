import { Llm, type Prompt } from 'vadu-llm';

import type { savedConnection } from './connection';
import { modelOptions } from './model-options';
import { withProviderFetch } from './request';

type Profile = Awaited<ReturnType<typeof savedConnection>>;
type Message = Pick<Prompt, 'model' | 'text' | 'preamble' | 'outputSchema'>;

// 原生模块通过增量回调区分流式生成与模型连通性检查。
export function completeModel(
  profile: Profile,
  message: Message,
  signal?: AbortSignal,
  emit?: (delta: string) => void,
  purpose: 'translation' | 'sentence' = 'translation',
) {
  const { headers } = profile;
  const { omitTemperature, omitSchema, providerOptions, automaticOptions } =
    modelOptions(
      profile,
      message.model,
      purpose !== 'sentence' && profile.thinkingStrategy === 'auto',
    );
  const temperature = omitTemperature ? null : profile.temperature;
  const outputSchema = omitSchema ? null : message.outputSchema;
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
        {
          ...message,
          temperature,
          providerOptions,
          automaticOptions,
          outputSchema,
        },
        open,
        read,
        onDelta,
      ),
    !emit ? 'json' : outputSchema ? 'schema-stream' : 'stream',
  );
}
