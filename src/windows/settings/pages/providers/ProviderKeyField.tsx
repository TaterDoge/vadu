import { Eye, EyeOff } from 'lucide';
import { computed, effect, type Signal, signal, Text, View } from 'nsh';

import { IconButton, iconButtonGlyph } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Icon } from '@/lib/ui/icons';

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
  keyVisible: Signal<boolean>;
}) {
  const { keyVisible } = props;
  const saved = signal<{ key: string; status: string }>();
  const apiKey = () => props.draftKey ?? saved()?.key ?? '';
  const keyStatus = () =>
    props.baseUrl ? (saved()?.status ?? '正在读取本地存储…') : '';
  const issue = computed(() =>
    props.draftKey === null ? '' : apiKeyError(props.draftKey.trim()),
  );

  effect(() => {
    const baseUrl = props.baseUrl;
    if (!baseUrl) return;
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

  function changeKey(value: string) {
    props.onChange(value);
    if (!value) keyVisible.set(false);
  }

  return (
    <View class="gap-1.5">
      <Text class={providerHeadingClass}>
        API Key<Text class="text-destructive"> *</Text>
      </Text>
      <InputGroup invalid={!!issue()} onFocusOut={props.onBlur}>
        <InputGroupInput
          testID="provider-api-key"
          accessibilityLabel="API Key（必填）"
          masked={!keyVisible()}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={2048}
          value={apiKey()}
          onValueChange={(value) => changeKey(value)}
          disabled={props.busy}
        />
        <InputGroupAddon align="inline-end" style={{ paddingEnd: 1 }}>
          <IconButton
            accessibilityLabel={keyVisible() ? '隐藏密钥' : '显示密钥'}
            disabled={props.busy || !apiKey()}
            onPress={() => keyVisible.set(!keyVisible())}
          >
            <Icon icon={keyVisible() ? EyeOff : Eye} {...iconButtonGlyph()} />
          </IconButton>
        </InputGroupAddon>
      </InputGroup>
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
              : 'API Key 将随新增服务商保存。')}
      </Text>
    </View>
  );
}
