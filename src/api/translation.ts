import { automaticSchema } from '../feature/dictionary/automatic';
import { dictionarySchema } from '../feature/dictionary/entry';
import {
  buildAutomaticMessages,
  buildDictionaryMessages,
} from '../feature/dictionary/messages';
import type { LanguageCode } from '../feature/language/catalog';
import { sentenceSchema } from '../feature/sentence/analysis';
import { buildSentenceMessages } from '../feature/sentence/messages';
import { type AppSettings, Settings } from '../feature/settings';
import type { PromptTemplate } from '../feature/settings/prompts/config';
import { buildTranslationMessages } from '../feature/settings/prompts/messages';
import { completeModel } from './completion';
import { savedConnection } from './connection';
import { ProviderRequestError } from './request';

const unsupportedSchemas = new Set<string>();
const outputSchemas = {
  auto: JSON.stringify(automaticSchema),
  dictionary: JSON.stringify(dictionarySchema),
  sentence: JSON.stringify(sentenceSchema),
};

export type TranslationRequest = {
  action: 'auto' | 'translate' | 'dictionary';
  dictionaryPrompt?: PromptTemplate;
  profileId: string;
  model: string;
  text: string;
  source: LanguageCode | 'auto';
  target: LanguageCode;
};

export type SentenceRequest = Omit<
  TranslationRequest,
  'action' | 'dictionaryPrompt'
> & {
  action: 'sentence';
  prompt?: PromptTemplate;
};

function buildMessages(
  request: TranslationRequest | SentenceRequest,
  settings: AppSettings,
) {
  const { dictionary, translationPrompts } = settings;
  switch (request.action) {
    case 'auto':
      return buildAutomaticMessages(dictionary, translationPrompts, request);
    case 'dictionary':
      return buildDictionaryMessages(dictionary, request);
    case 'sentence':
      return buildSentenceMessages(settings.sentencePrompts, request);
    case 'translate':
      return buildTranslationMessages(translationPrompts, request);
  }
}

export async function streamTranslation(
  request: TranslationRequest | SentenceRequest,
  signal: AbortSignal,
  emit: (delta: string) => void,
) {
  const { action, profileId, model } = request;
  const settings = await Settings.load();
  signal.throwIfAborted();
  const { userMessage, systemMessage } = buildMessages(request, settings);
  const profile = await savedConnection(profileId, signal);
  if (!profile.enabled || !profile.model.includes(model)) {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '请选择已启用且已设置模型的服务商。',
    );
  }
  const complete = (outputSchema: string | null) =>
    completeModel(
      profile,
      { model, text: userMessage, preamble: systemMessage, outputSchema },
      signal,
      emit,
      action === 'sentence' ? 'sentence' : 'translation',
    );

  if (action === 'translate') return complete(null);
  const key = JSON.stringify([
    profileId,
    profile.baseUrl,
    profile.protocol,
    model,
  ]);
  if (unsupportedSchemas.has(key)) return complete(null);
  try {
    await complete(outputSchemas[action]);
  } catch (cause) {
    if (
      !(cause instanceof ProviderRequestError) ||
      cause.code !== 'UNSUPPORTED_OUTPUT_SCHEMA'
    )
      throw cause;
    signal.throwIfAborted();
    await complete(null);
    unsupportedSchemas.add(key);
  }
}
