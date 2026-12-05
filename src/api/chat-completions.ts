import { providerConnectionsSupported, Settings } from '../feature/settings';
import type { ProviderProfile } from '../feature/settings/providers/config';
import { ProviderRequestError } from './request';

export type Connection = Pick<ProviderProfile, 'baseUrl' | 'headers'> & {
  key: string;
};
type Payload = {
  stream: boolean;
  model: string;
  temperature: number;
  /** 文本消息用字符串，视觉消息用内容片段数组。 */
  messages: { role: string; content: string | unknown[] }[];
};

export function requireDesktop() {
  if (!providerConnectionsSupported) {
    throw new ProviderRequestError(
      'PERMISSION_DENIED',
      '当前平台不支持服务商连接。',
    );
  }
}

export async function savedConnection(profileId: string, signal?: AbortSignal) {
  requireDesktop();
  const profile = await Settings.readProfile(profileId);
  signal?.throwIfAborted();
  if (!profile) {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '服务商配置不存在或已损坏。',
    );
  }
  if (profile.protocol !== 'chat-completions') {
    throw new ProviderRequestError(
      'UNSUPPORTED_PROTOCOL',
      '该 API 协议尚未接入。',
    );
  }
  // 密钥读取时再次比对请求地址，避免保存新地址后把新密钥交给旧请求。
  const key = await Settings.readProfileKey(profile.id, profile.baseUrl);
  signal?.throwIfAborted();
  if (!key) {
    throw new ProviderRequestError(
      'AUTH_FAILED',
      '请在设置中为此服务商填写 API Key。',
    );
  }
  return { ...profile, key };
}

export function providerEndpoint(
  { baseUrl, headers, key }: Connection,
  path: string,
) {
  const requestHeaders: Record<string, string> = JSON.parse(headers || '{}');
  requestHeaders.Authorization = `Bearer ${key}`;
  return {
    url: `${baseUrl.replace(/\/$/, '')}/${path}`,
    headers: requestHeaders,
  };
}

export function completion(
  profile: ProviderProfile,
  fields: Pick<Payload, 'model' | 'stream' | 'messages'>,
): Payload {
  return {
    ...JSON.parse(profile.providerOptions || '{}'),
    temperature: profile.temperature,
    ...fields,
  };
}
