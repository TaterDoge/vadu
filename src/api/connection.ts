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
  const { profile, key } = await Settings.readProfileConnection(
    profileId,
    signal,
  );
  if (!key) {
    throw new ProviderRequestError(
      'AUTH_FAILED',
      '请在设置中为此服务商填写 API Key。',
    );
  }
  return { ...profile, key };
}
