import { Llm } from 'vadu-llm';

import { Settings } from '../feature/settings';
import { buildTranslationMessages } from '../feature/settings/prompts/messages';
import type { LanguageCode } from '../languages';
import { savedConnection } from './connection';
import { ProviderRequestError, withProviderFetch } from './request';

export type TranslationRequest = {
  profileId: string;
  model: string;
  text: string;
  source: LanguageCode | 'auto';
  target: LanguageCode;
  preserveLayout: boolean;
};

export async function streamTranslation(
  {
    profileId,
    model,
    text,
    source,
    target,
    preserveLayout,
  }: TranslationRequest,
  signal: AbortSignal,
  emit: (delta: string) => void,
) {
  const { translationPrompts } = await Settings.load();
  signal.throwIfAborted();
  const { userMessage, systemMessage } = buildTranslationMessages(
    translationPrompts,
    { text, source, target, preserveLayout },
  );
  const profile = await savedConnection(profileId, signal);
  if (!profile.enabled || !profile.model.includes(model)) {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '请选择已启用且已设置模型的服务商。',
    );
  }
  const { temperature, providerOptions } = profile;
  await withProviderFetch(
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
        },
        open,
        read,
        (delta) => {
          signal.throwIfAborted();
          emit(delta);
        },
      ),
    true,
  );
}
