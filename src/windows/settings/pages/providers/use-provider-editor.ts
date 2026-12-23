import { randomUUID } from 'crypto';

import { cleanup, computed, linkedSignal, signal } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { toast } from '@/components/ui/toast';

import { ProviderRequestError } from '../../../../api/request';
import { Settings, settingsErrorMessage } from '../../../../feature/settings';
import {
  apiKeyError,
  defaultProfileFields,
  type ProviderProfile,
} from '../../../../feature/settings/providers/config';
import { useProviderWorkspace } from './provider-workspace-store';
import type { AdvancedFields } from './ProviderAdvancedFields';
import { useProviderModels } from './use-provider-models';

type ProviderFields = Omit<ProviderProfile, 'id' | keyof AdvancedFields> &
  AdvancedFields;
type Draft = ProviderFields & { id?: string };

function profileFields(value: Draft) {
  return {
    name: value.name.trim(),
    protocol: value.protocol,
    baseUrl: value.baseUrl.trim(),
    model: value.model,
    enabled: value.enabled,
    translationEnabled: value.translationEnabled,
    temperature: value.temperature ?? defaultProfileFields.temperature,
    providerOptions: value.providerOptions.trim(),
    headers: value.headers.trim(),
  };
}

export function useProviderEditor(profileId: string) {
  const workspace = useProviderWorkspace();
  const busy = signal(false);
  const saved = computed(() =>
    Settings.current()?.profiles.find((p) => p.id === profileId),
  );
  const draft = signal<Draft>(saved() ?? defaultProfileFields);
  const draftKey = signal<{ value: string; baseUrl: string } | null>(null);
  const keyVersion = signal(0);
  const deleteName = signal<string | null>(null);
  const keyAddress = computed(() => {
    const address = saved()?.baseUrl;
    return address === draft().baseUrl.trim() ? address : null;
  });
  const window = currentWindow();
  const windowActive = computed(() => {
    const state = window.state();
    return !state || (state.visible && state.focused);
  });
  // 连接、凭据或焦点变化时收起明文。无关字段的保存不打断录入。
  const keyVisible = linkedSignal(() => {
    windowActive();
    keyAddress();
    keyVersion();
    return false;
  });
  const connection = () => {
    const profile = saved();
    return keyAddress() && profile?.protocol === draft().protocol
      ? profile
      : null;
  };
  const toastId = 'provider-toast';
  function showToast(message: string, type: 'success' | 'info' = 'success') {
    if (!mounted) return;
    const options = { id: toastId, testID: toastId, duration: 3000 };
    if (type === 'info') toast.info(message, options);
    else toast.success(message, options);
  }
  function showError(message: string) {
    toast.error(message, { id: toastId, testID: toastId, duration: 5000 });
  }
  function showSaveError(cause: unknown) {
    showError(settingsErrorMessage(cause, '服务商修改未保存，请重试。'));
  }
  let mounted = true;
  cleanup(() => {
    mounted = false;
    draftKey.set(null);
    toast.dismiss(toastId);
  });

  const models = useProviderModels({
    draft,
    connection,
    draftKey: () => draftKey()?.value ?? null,
    busy,
    run,
    showToast,
    showError,
    errorMessage,
    // 地址由用户自己填写，直接连接；只补上先填密钥时缺失的地址边界。
    useAddress,
    changeModel: (model) => {
      patchDraft({ model });
      saveField('model', true);
    },
  });

  function errorMessage(cause: unknown) {
    return cause instanceof ProviderRequestError
      ? cause.message
      : settingsErrorMessage(cause, '操作失败，请重试。');
  }

  async function run(
    action: () => Promise<void>,
    onError?: (message: string) => void,
  ) {
    if (busy()) return;
    busy.set(true);
    if (!onError) toast.dismiss(toastId);
    try {
      await action();
    } catch (cause) {
      if (mounted) (onError ?? showError)(errorMessage(cause));
    } finally {
      busy.set(false);
    }
  }

  // 草稿密钥只对输入时的地址生效；先填密钥再填地址时，首个使用该密钥的地址成为边界。
  function useAddress(address: string) {
    const key = draftKey();
    if (key && !key.baseUrl) draftKey.set({ ...key, baseUrl: address });
  }

  function patchDraft(patch: Partial<ProviderFields>) {
    const value = draft();
    if (busy()) return;
    const addressChanged =
      patch.baseUrl !== undefined && patch.baseUrl !== value.baseUrl;
    if (addressChanged && (draftKey()?.baseUrl || saved())) {
      draftKey.set(null);
      keyVisible.set(false);
    }
    if (
      addressChanged ||
      patch.protocol !== undefined ||
      patch.headers !== undefined
    )
      models.resetModels();
    draft.set({ ...value, ...patch });
  }

  const pending = new Map<keyof ProviderFields, Promise<ProviderProfile>>();

  function saveField(field: keyof ProviderFields, revertOnError = false) {
    const current = draft();
    if (!current.id) return;
    const value = current[field];
    if (!pending.has(field) && Object.is(value, saved()?.[field])) return;
    const result = Settings.saveProfile(
      profileId,
      { [field]: profileFields(current)[field] },
      false,
    );
    pending.set(field, result);

    function finish(profile?: ProviderProfile) {
      if (pending.get(field) !== result) return false;
      pending.delete(field);
      // 只回写本次提交的字段，不覆盖后续输入或其他字段。
      if (mounted && profile && Object.is(draft()[field], value)) {
        draft.set({ ...draft(), [field]: profile[field] });
      }
      return true;
    }

    void result.then(
      (profile) => finish(profile),
      (cause) => {
        if (finish(revertOnError ? saved() : undefined)) showSaveError(cause);
      },
    );
  }

  function saveKey() {
    const key = draftKey();
    if (!draft().id || key === null) return;
    const value = key.value.trim();
    keyVisible.set(false);
    if (!apiKeyError(value)) models.resetModels();
    const result = Settings.saveProfile(
      profileId,
      { baseUrl: key.baseUrl },
      false,
      value,
    );
    draftKey.set(null);
    // 密钥单独写入时不会发布新 Profile，主动在写入之后刷新输入框。
    keyVersion.set(keyVersion() + 1);
    void result.then((profile) => {
      if (!mounted || draft().baseUrl.trim() !== key.baseUrl) return;
      draft.set({ ...draft(), baseUrl: profile.baseUrl });
      toast.dismiss(toastId);
    }, showSaveError);
  }

  function requestCreate() {
    if (draft().id) return;
    void run(async () => {
      const fields = profileFields(draft());
      Settings.checkProfile({ id: profileId, ...fields });
      const key = draftKey()?.value.trim() ?? '';
      const issue = apiKeyError(key);
      if (issue) {
        showError(issue);
        return;
      }
      keyVisible.set(false);
      draftKey.set(null);
      const profile = await Settings.saveProfile(profileId, fields, true, key);
      if (!mounted) return;
      draft.set(profile);
      workspace.clearFilters();
      showToast('服务商已新增。');
    });
  }

  function requestDuplicate() {
    const profile = saved();
    if (!profile) return;
    void run(async () => {
      const duplicate = await Settings.duplicateProfile(
        profile.id,
        randomUUID(),
      );
      if (!mounted) return;
      workspace.clearFilters();
      workspace.selectedId.set(duplicate.id);
    });
  }

  function confirmDelete() {
    if (deleteName() === null) return;
    deleteName.set(null);
    void run(async () => {
      await Settings.removeProfile(profileId);
      if (mounted) workspace.selectFirstVisible();
    });
  }

  return {
    busy,
    draft,
    keyAddress: () => (windowActive() ? keyAddress() : null),
    keyVersion,
    draftKey,
    keyVisible,
    models,
    deleteName,
    patchDraft,
    saveField,
    saveKey,
    requestCreate,
    requestDuplicate,
    requestDelete: () => deleteName.set(saved()?.name ?? null),
    confirmDelete,
  };
}
