import { Llm } from 'vadu-llm';

import { dictionarySchema } from '../feature/dictionary/entry';
import type { TranslationAction } from '../feature/dictionary/lookup';
import { buildDictionaryMessages } from '../feature/dictionary/messages';
import type { LanguageCode } from '../feature/language/catalog';
import { Settings } from '../feature/settings';
import type { PromptTemplate } from '../feature/settings/prompts/config';
import { buildTranslationMessages } from '../feature/settings/prompts/messages';
import { savedConnection } from './connection';
import { ProviderRequestError, withProviderFetch } from './request';

const unsupportedSchemas = new Set<string>();
const outputSchema = JSON.stringify(dictionarySchema);

export type TranslationRequest = {
  action: TranslationAction;
  dictionaryPrompt?: PromptTemplate;
  profileId: string;
  model: string;
  text: string;
  source: LanguageCode | 'auto';
  target: LanguageCode;
};

export async function streamTranslation(
  request: TranslationRequest,
  signal: AbortSignal,
  emit: (delta: string) => void,
) {
  const { action, profileId, model } = request;
  const { translationPrompts, dictionary } = await Settings.load();
  signal.throwIfAborted();
  const { userMessage, systemMessage } =
    action === 'dictionary'
      ? buildDictionaryMessages(dictionary, request)
      : buildTranslationMessages(translationPrompts, request);
  const profile = await savedConnection(profileId, signal);
  if (!profile.enabled || !profile.model.includes(model)) {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '请选择已启用且已设置模型的服务商。',
    );
  }
  const { temperature, providerOptions } = profile;
  const complete = (schema: string | null) =>
    withProviderFetch(
      profile.headers,
      signal,
      (open, read) =>
        Llm.complete(
          profile,
          {
            model,
            text: userMessage,
            preamble: systemMessage,
            temperature,
            providerOptions,
            outputSchema: schema,
          },
          open,
          read,
          (delta) => {
            signal.throwIfAborted();
            emit(delta);
          },
        ),
      schema ? 'schema-stream' : 'stream',
    );

  if (action !== 'dictionary') return complete(null);
  const key = JSON.stringify([
    profileId,
    profile.baseUrl,
    profile.protocol,
    model,
  ]);
  if (unsupportedSchemas.has(key)) return complete(null);
  try {
    await complete(outputSchema);
  } catch (cause) {
    if (
      !(cause instanceof ProviderRequestError) ||
      cause.code !== 'UNSUPPORTED_OUTPUT_SCHEMA'
    )
      throw cause;
    signal.throwIfAborted();
    unsupportedSchemas.add(key);
    await complete(null);
  }
}
