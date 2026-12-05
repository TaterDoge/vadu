import { Eye, EyeOff } from 'lucide';
import {
  cleanup,
  computed,
  effect,
  type Signal,
  signal,
  Text,
  View,
} from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { IconButton, iconButtonGlyph } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Icon } from '@/lib/ui/icons';

import {
  providerConnectionsSupported,
  Settings,
  settingsErrorMessage,
} from '../../../../feature/settings';
import { apiKeyError } from '../../../../feature/settings/providers/config';
import { hintClass, providerHeadingClass } from './providerStyles';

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
  const savedKey = signal('');
  const keyStatus = signal('');
  const apiKey = () => props.draftKey ?? savedKey();
  const issue = computed(() =>
    props.draftKey === null ? '' : apiKeyError(props.draftKey.trim()),
  );
  const window = currentWindow();
  const windowActive = computed(() => {
    const state = window.state();
    return !state || (state.visible && state.focused);
  });

  effect(() => {
    const baseUrl = windowActive() ? props.baseUrl : null;
    // 仅在连接或凭据改变时刷新，不因无关字段保存打断密钥录入。
    void props.keyVersion;
    keyVisible.set(false);
    savedKey.set('');
    keyStatus.set(baseUrl ? '正在读取本地存储…' : '');
    if (!baseUrl) return;
    let current = true;
    void Settings.readProfileKey(props.profileId, baseUrl)
      .then((key) => {
        if (!current) return;
        savedKey.set(key ?? '');
        keyStatus.set(key ? '已保存 API Key' : '未设置 API Key');
      })
      .catch((cause) => {
        if (current)
          keyStatus.set(settingsErrorMessage(cause, '无法读取本地存储。'));
      });
    cleanup(() => {
      current = false;
    });
  });

  cleanup(() => savedKey.set(''));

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
          onChange={({ value }) => changeKey(value)}
          disabled={!providerConnectionsSupported || props.busy}
        />
        <InputGroupAddon align="inline-end" style={{ paddingEnd: 1 }}>
          <IconButton
            accessibilityLabel={keyVisible() ? '隐藏密钥' : '显示密钥'}
            disabled={!providerConnectionsSupported || props.busy || !apiKey()}
            onPress={() => keyVisible.set(!keyVisible())}
          >
            <Icon icon={keyVisible() ? EyeOff : Eye} {...iconButtonGlyph()} />
          </IconButton>
        </InputGroupAddon>
      </InputGroup>
      <Text
        class={issue() ? 'text-xs text-destructive' : hintClass}
        accessibilityLiveRegion="polite"
      >
        {providerConnectionsSupported
          ? issue() ||
            (props.draftKey === null
              ? keyStatus() || '填写服务商的 API Key。'
              : props.editing
                ? '离开此处后自动保存 API Key。'
                : 'API Key 将随新增服务商保存。')
          : '当前平台不支持服务商连接。'}
      </Text>
    </View>
  );
}
