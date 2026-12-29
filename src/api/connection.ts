import { Settings } from '../feature/settings';
import type {
  ProviderProfile,
  UtilityModel,
} from '../feature/settings/providers/config';
import { ProviderRequestError } from './request';

export type Connection = Pick<
  ProviderProfile,
  'baseUrl' | 'headers' | 'protocol'
> & {
  key: string;
};

export type UtilityConnection = NonNullable<UtilityModel> &
  Pick<ProviderProfile, 'baseUrl' | 'protocol'>;

export async function savedConnection(
  profileId: string,
  signal?: AbortSignal,
  utility?: UtilityConnection,
) {
  const { profile, key, utilityModel, thinkingStrategy } =
    await Settings.readProfileConnection(profileId, signal);
  if (
    utility &&
    (utilityModel?.profileId !== profileId ||
      utilityModel.model !== utility.model ||
      profile.baseUrl !== utility.baseUrl ||
      profile.protocol !== utility.protocol)
  ) {
    throw new ProviderRequestError('INVALID_CONFIG', '工具模型配置已变更。');
  }
  if (!key) {
    throw new ProviderRequestError(
      'AUTH_FAILED',
      '请在设置中为此服务商填写 API Key。',
    );
  }
  return { ...profile, key, thinkingStrategy };
}
