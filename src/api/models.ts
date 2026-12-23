import { Llm } from 'vadu-llm';

import {
  isValidApiKey,
  isValidModelId,
  normalizeBaseUrl,
  type ProviderProfile,
} from '../feature/settings/providers/config';
import { completeModel } from './completion';
import { type Connection, savedConnection } from './connection';
import { ProviderRequestError, withProviderFetch } from './request';

export function isLocalGateway(address: string) {
  const url = URL.parse(address);
  return !!url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

export async function listPublicLocalModels(
  address: string,
  signal: AbortSignal,
) {
  const baseUrl = normalizeBaseUrl(address.trim()).href;
  if (!isLocalGateway(baseUrl))
    throw new ProviderRequestError('INVALID_CONFIG', '仅支持本机网关。');
  // 只请求公开目录，不携带服务商凭据或自定义请求头。
  const ids = await withProviderFetch('', signal, (open, read) =>
    Llm.listModels(
      { protocol: 'chat-completions', baseUrl, key: '' },
      (request) => open({ ...request, headers: [] }),
      read,
    ),
  );
  return normalizeIds(ids);
}

function normalizeIds(ids: string[]) {
  return [...new Set(ids.filter(isValidModelId).map((id) => id.trim()))].sort();
}

async function models(connection: Connection, signal?: AbortSignal) {
  const ids = await withProviderFetch(
    connection.headers,
    signal,
    (open, read) => Llm.listModels(connection, open, read),
  );
  return normalizeIds(ids);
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
  await completeModel(
    profile,
    { model, text: 'Reply with OK.', preamble: null },
    signal,
  );
}
