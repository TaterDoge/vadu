import { Settings } from '../feature/settings';
import type { ProviderProfile } from '../feature/settings/providers/config';
import { ProviderRequestError } from './request';

export type Connection = Pick<
  ProviderProfile,
  'baseUrl' | 'headers' | 'protocol'
> & {
  key: string;
};

export async function savedConnection(profileId: string, signal?: AbortSignal) {
  const profile = await Settings.readProfile(profileId);
  signal?.throwIfAborted();
  if (!profile) {
    throw new ProviderRequestError(
      'INVALID_CONFIG',
      '服务商配置不存在或已损坏。',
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
