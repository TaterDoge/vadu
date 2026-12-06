import { Llm } from 'vadu-llm';

import {
  isValidApiKey,
  isValidModelId,
  normalizeBaseUrl,
  type ProviderProfile,
} from '../feature/settings/providers/config';
import { type Connection, savedConnection } from './connection';
import { ProviderRequestError, withProviderFetch } from './request';

async function models(connection: Connection, signal?: AbortSignal) {
  const ids = await withProviderFetch(
    connection.headers,
    signal,
    (open, read) => Llm.listModels(connection, open, read),
  );
  return [...new Set(ids.filter(isValidModelId).map((id) => id.trim()))]
    .sort()
    .slice(0, 500);
}

export async function listModels(profileId: string, signal?: AbortSignal) {
  return models(await savedConnection(profileId, signal), signal);
}

export async function listModelsDraft(
  protocol: ProviderProfile['protocol'],
  address: string,
  key: string,
  signal?: AbortSignal,
) {
  key = key.trim();
  if (!isValidApiKey(key)) {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '请输入不含空白的有效 API Key。',
    );
  }
  const baseUrl = normalizeBaseUrl(address.trim()).href;
  return models({ protocol, baseUrl, headers: '', key }, signal);
}

export async function checkModel(
  profileId: string,
  model: string,
  signal?: AbortSignal,
) {
  model = model.trim();
  if (!isValidModelId(model)) {
    throw new ProviderRequestError('INVALID_CONFIG', '请选择有效的模型 ID。');
  }
  const profile = await savedConnection(profileId, signal);
  const { temperature, providerOptions } = profile;
  await withProviderFetch(profile.headers, signal, (open, read) =>
    Llm.complete(
      profile,
      {
        model,
        text: 'Reply with OK.',
        preamble: null,
        temperature,
        providerOptions,
      },
      open,
      read,
      null,
    ),
  );
}
