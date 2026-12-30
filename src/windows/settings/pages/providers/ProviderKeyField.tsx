import { computed, effect, linkedSignal, signal, Text, View } from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { PasswordInput } from '@/components/ui/password-input';

import { PasswordToggle } from '../../../../components/PasswordToggle';
import { Settings, settingsErrorMessage } from '../../../../feature/settings';
import { apiKeyError } from '../../../../feature/settings/providers/config';
import { hintClass, providerHeadingClass } from './provider-styles';

export function ProviderKeyField(props: {
  profileId: string;
  baseUrl: string | null;
  keyVersion: number;
  editing: boolean;
  busy: boolean;
  draftKey: string | null;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const window = currentWindow();
  const windowActive = computed(() => {
    const state = window.state();
    return !state || (state.visible && state.focused);
  });
  const saved = signal<{ key: string; status: string }>();
  const apiKey = () => props.draftKey ?? saved()?.key ?? '';
  const hasKey = computed(() => !!apiKey());
  // 清空、保存、切换地址或窗口失焦时收起明文，继续输入时保留显示状态。
  const keyVisible = linkedSignal(() => {
    windowActive();
    hasKey();
    void props.baseUrl;
    void props.keyVersion;
    return false;
  });
  const keyStatus = () =>
    windowActive() && props.baseUrl
      ? (saved()?.status ?? '正在读取本地存储…')
      : '';
  const issue = computed(() =>
    props.draftKey === null ? '' : apiKeyError(props.draftKey.trim()),
  );

  effect(() => {
    const baseUrl = props.baseUrl;
    if (!windowActive() || !baseUrl) return;
    void props.keyVersion;
    let current = true;
    void Settings.readProfileKey(props.profileId, baseUrl)
      .then((key) => {
        if (current)
          saved.set({
            key: key ?? '',
            status: key ? '已保存 API Key' : '未设置 API Key',
          });
      })
      .catch((cause) => {
        if (current)
          saved.set({
            key: '',
            status: settingsErrorMessage(cause, '无法读取本地存储。'),
          });
      });
    // 地址改变、失焦或卸载时立即丢弃旧凭据，过期的读取结果也不能回填。
    return () => {
      current = false;
      saved.set(undefined);
    };
  });

  return (
    <View class="gap-1.5" onFocusOut={props.onBlur}>
      <Text class={providerHeadingClass}>
        API Key<Text class="text-destructive"> *</Text>
      </Text>
      <PasswordInput
        testID="provider-api-key"
        accessibilityLabel="API Key（必填）"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={2048}
        invalid={!!issue()}
        disabled={props.busy}
        value={apiKey()}
        onValueChange={props.onChange}
        visible={keyVisible()}
        onVisibleChange={keyVisible.set}
      >
        <PasswordToggle
          accessibilityLabel={keyVisible() ? '隐藏密钥' : '显示密钥'}
          disabled={props.busy || !hasKey()}
        />
      </PasswordInput>
      <Text class={hintClass}>密钥在本机明文保存，不包含在配置备份中。</Text>
      <Text
        class={issue() ? 'text-xs text-destructive' : hintClass}
        accessibilityLiveRegion="polite"
      >
        {issue() ||
          (props.draftKey === null
            ? keyStatus() || '填写服务商的 API Key。'
            : props.editing
              ? '离开此处后自动保存 API Key。'
              : 'API Key 将随保存服务商一并保存。')}
      </Text>
    </View>
  );
}
