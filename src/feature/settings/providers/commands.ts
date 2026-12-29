import { hasFields, isRecord } from '../../../lib/utils/record';
import { appStorage } from '../../storage';
import { updateSettings, withSettings } from '../store';
import { invalidConfig, SettingsError } from '../validation';
import {
  apiKeyError,
  checkProfile,
  decodeUtilityModel,
  defaultProfileFields,
  isValidApiKey,
  type ProviderProfile,
  type UtilityModel,
} from './config';
import { decodeModelThinking, type ThinkingPreset } from './thinking';

function requireProfile(profiles: ProviderProfile[], id: string) {
  const profile = profiles.find((item) => item.id === id);
  if (!profile) {
    throw new SettingsError('INVALID_CONFIG', '服务商配置不存在或已损坏。');
  }
  return profile;
}

export function setUtilityModel(value: UtilityModel) {
  return updateSettings('profiles', (settings) => {
    const selected = decodeUtilityModel(value, settings.profiles);
    if (value !== null && !selected)
      throw invalidConfig('请选择已启用的服务商和已保存的工具模型。');
    settings.utilityModel = selected;
  });
}

export function readProfileConnection(
  id: string,
  signal: AbortSignal | undefined,
) {
  return withSettings(
    'profiles',
    async ({ profiles, utilityModel, general }) => {
      signal?.throwIfAborted();
      const profile = requireProfile(profiles, id);
      const key = await readBoundKey(id, profile.baseUrl);
      signal?.throwIfAborted();
      return {
        profile,
        key,
        utilityModel,
        thinkingStrategy: general.thinkingStrategy,
      };
    },
  );
}

function secretStorageKey(id: string) {
  return `vadu.secret.${id}`;
}

export function readProfileKey(id: string, baseUrl: string) {
  // 地址校验与密钥读取之间不能插入服务商保存或删除。
  return withSettings('profiles', async ({ profiles }) => {
    const profile = requireProfile(profiles, id);
    if (baseUrl !== profile.baseUrl) {
      throw new SettingsError(
        'INVALID_CONFIG',
        '接口地址已变更，请重新打开服务商后再试。',
      );
    }

    return readBoundKey(id, baseUrl);
  });
}

export async function readBoundKey(id: string, baseUrl: string) {
  const data = await appStorage.getItem(secretStorageKey(id));
  if (data === null) return null;
  const damaged = () => invalidConfig('API Key 数据损坏，请重新输入。');
  let secret: unknown;
  try {
    secret = JSON.parse(data);
  } catch {
    throw damaged();
  }
  if (
    !hasFields(secret, ['base_url', 'key']) ||
    typeof secret.base_url !== 'string' ||
    typeof secret.key !== 'string' ||
    !isValidApiKey(secret.key)
  ) {
    throw damaged();
  }
  return secret.base_url === baseUrl ? secret.key : null;
}

export function saveModelThinking(
  id: string,
  model: string,
  preset: ThinkingPreset,
) {
  return updateSettings('profiles', (settings) => {
    const profile = requireProfile(settings.profiles, id);
    if (!profile.model.includes(model)) throw invalidConfig('该模型已移除。');
    profile.modelThinking = decodeModelThinking(
      { ...profile.modelThinking, [model]: preset },
      profile.model,
    );
  });
}

export function saveProfile(
  id: string,
  changes: Partial<Omit<ProviderProfile, 'id'>>,
  create: boolean,
  key: string | null = null,
) {
  return withSettings('profiles', async (settings, commit) => {
    const { profiles, utilityModel } = settings;
    const index = profiles.findIndex((profile) => profile.id === id);
    if (create !== (index === -1)) {
      throw invalidConfig('服务商配置已变更，请重新打开后再保存。');
    }
    const previous = profiles[index];
    const { profile } = checkProfile({
      ...(previous ?? defaultProfileFields),
      ...changes,
      id,
    });
    if (key !== null || previous?.baseUrl !== profile.baseUrl) {
      const issue = apiKeyError(key ?? '');
      if (issue) throw invalidConfig(issue);
    }

    const changed = JSON.stringify(profile) !== JSON.stringify(previous);
    if (create) profiles.push(profile);
    else profiles[index] = profile;
    if (
      utilityModel?.profileId === id &&
      (!profile.enabled ||
        !profile.model.includes(utilityModel.model) ||
        previous?.baseUrl !== profile.baseUrl ||
        previous.protocol !== profile.protocol)
    )
      settings.utilityModel = null;
    if (key === null) {
      if (changed) await commit();
      return profile;
    }

    const write = () => saveKey(id, profile.baseUrl, key);
    if (changed) await commitWithKeyChange(id, write, commit);
    else await write();
    return profile;
  });
}

async function saveKey(id: string, baseUrl: string, key: string) {
  try {
    await appStorage.setItem(
      secretStorageKey(id),
      JSON.stringify({ base_url: baseUrl, key }),
    );
  } catch (cause) {
    throw new SettingsError(
      'CREDENTIAL_WRITE_FAILED',
      isRecord(cause) && cause.code === 'ERR_NSH_QUOTA_EXCEEDED'
        ? '本地存储空间不足，API Key 未保存。'
        : '无法保存 API Key，请重新输入后再试。',
    );
  }
}

async function commitWithKeyChange(
  id: string,
  changeKey: () => Promise<unknown>,
  commit: () => Promise<void>,
) {
  const storageKey = secretStorageKey(id);
  const previous = await appStorage.getItem(storageKey);
  await changeKey();
  try {
    await commit();
  } catch (cause) {
    // 在同一队列内恢复原始存储值，包括已有但损坏的凭据记录。
    try {
      if (previous === null) await appStorage.removeItem(storageKey);
      else await appStorage.setItem(storageKey, previous);
    } catch {
      throw new SettingsError(
        'CREDENTIAL_ROLLBACK_FAILED',
        '服务商配置未保存，无法恢复原 API Key，请检查本地存储后重试。',
      );
    }
    throw cause;
  }
}

// 在配置队列内逐个写入，后续密钥或配置提交失败时按相反顺序回滚。
export function commitWithProfileKeys(
  keys: { id: string; baseUrl: string; key: string }[],
  commit: () => Promise<void>,
) {
  function write(index: number): Promise<void> {
    if (index === keys.length) return commit();
    const { id, baseUrl, key } = keys[index];
    return commitWithKeyChange(
      id,
      () => saveKey(id, baseUrl, key),
      () => write(index + 1),
    );
  }
  return write(0);
}

export function duplicateProfile(sourceId: string, id: string) {
  return withSettings('profiles', async ({ profiles }, commit) => {
    const source = profiles.find((profile) => profile.id === sourceId);
    if (!source) {
      throw new SettingsError('INVALID_CONFIG', '服务商配置不存在或已损坏。');
    }
    if (profiles.some((profile) => profile.id === id)) {
      throw invalidConfig('服务商 ID 已存在。');
    }

    const suffix = '（副本）';
    const name = `${[...source.name.trim()]
      .slice(0, 100 - [...suffix].length)
      .join('')}${suffix}`;
    const { profile } = checkProfile({ ...source, id, name });
    const key = await readBoundKey(source.id, source.baseUrl);
    profiles.push(profile);
    if (key === null) {
      await commit();
      return profile;
    }

    await commitWithKeyChange(
      profile.id,
      () => saveKey(profile.id, profile.baseUrl, key),
      commit,
    );
    return profile;
  });
}

export function removeProfile(id: string) {
  return withSettings('profiles', async (settings, commit) => {
    const { profiles } = settings;
    const index = profiles.findIndex((profile) => profile.id === id);
    if (index === -1) throw invalidConfig('服务商配置已不存在。');
    profiles.splice(index, 1);
    if (settings.utilityModel?.profileId === id) settings.utilityModel = null;
    await commitWithKeyChange(
      id,
      () => appStorage.removeItem(secretStorageKey(id)),
      commit,
    );
  });
}

export function orderProfiles(ids: string[]) {
  return updateSettings('profiles', (settings) => {
    const byId = new Map(
      settings.profiles.map((profile) => [profile.id, profile]),
    );
    const visible = new Set(ids);
    if (visible.size !== ids.length || ids.some((id) => !byId.has(id))) {
      throw new SettingsError(
        'INVALID_CONFIG',
        '服务商列表已变更，请重试排序。',
      );
    }
    // 只替换本次参与排序的位置，保留筛选隐藏的条目。
    let index = 0;
    settings.profiles = settings.profiles.map((profile) =>
      visible.has(profile.id) ? byId.get(ids[index++])! : profile,
    );
  });
}
