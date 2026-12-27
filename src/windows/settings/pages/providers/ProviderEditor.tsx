import { Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import type { ProviderProfile } from '../../../../feature/settings/providers/config';
import { DeleteProviderDialog } from './DeleteProviderDialog';
import { hintClass, providerHeadingClass } from './provider-styles';
import { ProviderAdvancedFields } from './ProviderAdvancedFields';
import { ProviderKeyField } from './ProviderKeyField';
import { ProviderModelPicker } from './ProviderModelPicker';
import { useProviderEditor } from './use-provider-editor';
import { ProviderModelsContext } from './use-provider-models';

const protocols = [
  { value: 'chat-completions', title: 'Chat Completions (/chat/completions)' },
  { value: 'responses', title: 'Responses (/responses)' },
  { value: 'anthropic-messages', title: 'Anthropic Messages (/v1/messages)' },
] satisfies Array<{ value: ProviderProfile['protocol']; title: string }>;

export function ProviderEditor(props: { profileId: string }) {
  // 工作区按 ID 挂载编辑器；切换 ID 会卸载并清理当前草稿。
  const profileId = props.profileId;
  const {
    busy,
    draft,
    keyAddress,
    keyVersion,
    draftKey,
    models,
    deleteName,
    patchDraft,
    saveField,
    saveKey,
    requestCreate,
    requestDuplicate,
    requestDelete,
    confirmDelete,
  } = useProviderEditor(profileId);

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
          onValueChange={(value) => patchDraft({ name: value })}
          onBlur={() => saveField('name')}
        />
      </View>
      <View class="gap-1.5">
        <View class="flex-row items-center justify-between gap-2">
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class={providerHeadingClass}>参与浮窗翻译</Text>
            <Text class={hintClass}>
              关闭后仅用于工具模型，不创建翻译卡片。
            </Text>
          </View>
          <Switch
            testID="provider-translation-enabled"
            accessibilityLabel="参与浮窗翻译"
            disabled={busy()}
            checked={draft().translationEnabled}
            onCheckedChange={(checked) => {
              patchDraft({ translationEnabled: checked });
              saveField('translationEnabled', true);
            }}
            size="sm"
          />
        </View>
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
          onValueChange={(value) => patchDraft({ baseUrl: value })}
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
          <KubaiIcon.RevealButton
            name="copy"
            testID="provider-copy"
            accessibilityLabel="复制"
            disabled={busy()}
            onPress={requestDuplicate}
          />
        </If>
        <If
          when={draft().id !== undefined}
          else={
            <View class="flex-1 items-end">
              <Button
                accessibilityLabel="保存服务商"
                variant="secondary"
                disabled={busy()}
                onPress={requestCreate}
              >
                <KubaiIcon name="save" size={18} />
                保存服务商
              </Button>
            </View>
          }
        >
          <KubaiIcon.RevealButton
            name="trash"
            accessibilityLabel="删除"
            disabled={busy()}
            onPress={requestDelete}
          />
        </If>
      </View>
      <DeleteProviderDialog
        name={deleteName()}
        onCancel={() => deleteName.set(null)}
        onConfirm={confirmDelete}
      />
    </View>
  );
}
