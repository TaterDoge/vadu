import { randomUUID } from 'crypto';

import { cleanup, computed, signal, Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';

import { ProviderRequestError } from '../../../../api/request';
import { Settings, settingsErrorMessage } from '../../../../feature/settings';
import {
  apiKeyError,
  defaultProfileFields,
  type ProviderProfile,
} from '../../../../feature/settings/providers/config';
import { useProviderWorkspace } from './provider-workspace-store';
import {
  type AdvancedFields,
  ProviderAdvancedFields,
} from './ProviderAdvancedFields';
import {
  type ProviderConfirmation,
  ProviderConfirmationDialog,
} from './ProviderConfirmationDialog';
import { ProviderKeyField } from './ProviderKeyField';
import { ProviderModelPicker } from './ProviderModelPicker';
import { hintClass, providerHeadingClass } from './providerStyles';
import {
  ProviderModelsContext,
  useProviderModels,
} from './use-provider-models';

type ProviderFields = Omit<ProviderProfile, 'id' | keyof AdvancedFields> &
  AdvancedFields;
type Draft = ProviderFields & { id?: string };
type Confirmation = ProviderConfirmation & {
  action: () => Promise<void>;
};

const protocols = [
  { value: 'chat-completions', title: 'Chat Completions (/chat/completions)' },
  { value: 'responses', title: 'Responses (/responses)' },
  { value: 'anthropic-messages', title: 'Anthropic Messages (/v1/messages)' },
] satisfies Array<{ value: ProviderFields['protocol']; title: string }>;

function profileFields(value: Draft) {
  return {
    name: value.name.trim(),
    protocol: value.protocol,
    baseUrl: value.baseUrl.trim(),
    model: value.model,
    enabled: value.enabled,
    temperature: value.temperature ?? defaultProfileFields.temperature,
    providerOptions: value.providerOptions.trim(),
    headers: value.headers.trim(),
  };
}

export function ProviderEditor(props: { profileId: string }) {
  // 工作区按 ID 挂载编辑器；切换 ID 会卸载并清理当前草稿。
  const profileId = props.profileId;
  const workspace = useProviderWorkspace();
  const busy = signal(false);
  const saved = computed(() =>
    Settings.current()?.profiles.find((p) => p.id === profileId),
  );
  const draft = signal<Draft>(saved() ?? defaultProfileFields);
  const draftKey = signal<{ value: string; baseUrl: string } | null>(null);
  const keyVisible = signal(false);
  const keyVersion = signal(0);
  const confirmation = signal<Confirmation | null>(null);
  const keyAddress = computed(() => {
    const address = saved()?.baseUrl;
    return address === draft().baseUrl.trim() ? address : null;
  });
  const connection = () => {
    const profile = saved();
    return keyAddress() && profile?.protocol === draft().protocol
      ? profile
      : null;
  };
  const toastId = 'provider-toast';
  function showToast(message: string) {
    if (mounted)
      toast(message, { id: toastId, testID: toastId, duration: 3000 });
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
    if (addressChanged || patch.protocol !== undefined) models.resetModels();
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
    if (busy() || draft().id) return;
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
    if (!profile || busy()) return;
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

  function requestDelete() {
    const profile = saved();
    if (!profile || busy()) return;
    confirmation.set({
      title: '删除服务商？',
      description: `删除「${profile.name}」及其 API Key。`,
      button: '确认删除',
      action: async () => {
        await Settings.removeProfile(profile.id);
        if (mounted) workspace.selectFirstVisible();
      },
    });
  }

  function runConfirmation() {
    const selected = confirmation();
    if (!selected) return;
    confirmation.set(null);
    void run(selected.action);
  }

  return (
    <View class="gap-2.5">
      <View class="gap-1.5">
        <View class="flex-row items-center justify-between gap-2">
          <Text class={providerHeadingClass}>名称</Text>
          <Switch
            testID="provider-enabled"
            accessibilityLabel="启用服务商"
            disabled={busy()}
            checked={draft().enabled}
            onCheckedChange={(checked) => {
              patchDraft({ enabled: checked });
              saveField('enabled', true);
            }}
            size="sm"
          />
        </View>
        <Input
          testID="provider-name"
          accessibilityLabel="名称（必填）"
          maxLength={100}
          readOnly={busy()}
          value={draft().name}
          onChange={({ value }) => patchDraft({ name: value })}
          onBlur={() => saveField('name')}
        />
      </View>
      <View class="gap-1.5">
        <Text class={providerHeadingClass}>API 协议</Text>
        <Select
          value={draft().protocol}
          onValueChange={(value) => {
            const protocol = protocols.find((item) => item.value === value);
            if (!protocol) return;
            patchDraft({ protocol: protocol.value });
            saveField('protocol', true);
          }}
          disabled={busy()}
        >
          <SelectTrigger
            testID="provider-protocol"
            accessibilityLabel="API 协议"
          />
          <SelectContent cover={false}>
            <Each of={protocols}>
              {(item) => (
                <SelectItem value={item().value}>{item().title}</SelectItem>
              )}
            </Each>
          </SelectContent>
        </Select>
      </View>
      <View class="gap-1.5">
        <Text class={providerHeadingClass}>
          接口地址（Base URL）<Text class="text-destructive"> *</Text>
        </Text>
        <Input
          testID="provider-base-url"
          accessibilityLabel="接口地址（Base URL，必填）"
          placeholder={
            draft().protocol === 'anthropic-messages'
              ? 'https://api.anthropic.com/v1'
              : 'https://api.openai.com/v1'
          }

          maxLength={2000}
          readOnly={busy()}
          value={draft().baseUrl}
          onChange={({ value }) => patchDraft({ baseUrl: value })}
          onBlur={() => saveField('baseUrl')}
        />
        <Text class={hintClass}>填写含版本路径的接口根地址。</Text>
      </View>
      <ProviderKeyField
        profileId={profileId}
        baseUrl={keyAddress()}
        keyVersion={keyVersion()}
        editing={draft().id !== undefined}
        busy={busy()}
        draftKey={draftKey()?.value ?? null}
        onChange={(value) =>
          draftKey.set({ value, baseUrl: draft().baseUrl.trim() })
        }
        onBlur={saveKey}
        keyVisible={keyVisible}
      />
      <ProviderModelsContext.Provider value={models}>
        <ProviderModelPicker />
      </ProviderModelsContext.Provider>
      <ProviderAdvancedFields
        value={draft()}
        busy={busy()}
        onChange={patchDraft}
        onBlur={saveField}
      />
      <View class="flex-row items-center justify-between gap-2">
        <If when={draft().id !== undefined}>
          <Button
            testID="provider-copy"
            accessibilityLabel="复制"
            disabled={busy()}
            onPress={requestDuplicate}
            variant="outline"
          >
            复制
          </Button>
        </If>
        <If
          when={draft().id !== undefined}
          else={
            <View class="flex-1 items-end">
              <Button
                accessibilityLabel="新增服务商"
                disabled={busy()}
                onPress={requestCreate}
              >
                新增服务商
              </Button>
            </View>
          }
        >
          <Button
            accessibilityLabel="删除"
            disabled={busy()}
            onPress={requestDelete}
            variant="destructive"
          >
            删除
          </Button>
        </If>
      </View>
      <ProviderConfirmationDialog
        value={confirmation()}
        onCancel={() => confirmation.set(null)}
        onConfirm={runConfirmation}
      />
    </View>
  );
}
