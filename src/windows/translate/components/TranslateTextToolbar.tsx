import { Copy, Eraser, Square, Volume2 } from 'lucide';
import { Clipboard, signal, Text, View } from 'nsh';

import { IconButton, iconButtonGlyph } from '@/components/ui/button';
import { Icon } from '@/lib/ui/icons';
import { alpha, colors } from '@/lib/ui/theme';

// Gallery 的默认悬停色与灰底面板同色。
const toolHoverStyle = () => ({
  backgroundColor: alpha(colors.foreground, 0.05),
});

export function TranslateTextToolbar(props: {
  value: string;
  label: '原文' | '译文';
  speech?: { playing: boolean; failed: boolean; toggle: () => void };
  clear?: { disabled: boolean; onPress: () => void };
}) {
  const copyFailedFor = signal<string | null>(null);
  const hasText = () => !!props.value.trim();
  const error = () =>
    copyFailedFor() === props.value
      ? '复制' + props.label + '失败'
      : props.speech?.failed
        ? '朗读译文失败'
        : '';

  async function copy() {
    const text = props.value;
    try {
      await Clipboard.writeText(text);
      copyFailedFor.set(null);
    } catch {
      copyFailedFor.set(text);
    }
  }

  return (
    <View class="mx-1 mb-1 shrink-0 flex-row items-center gap-1">
      <IconButton
        size="sm"
        accessibilityLabel={
          (props.speech?.playing ? '停止朗读' : '朗读') + props.label
        }
        hoverStyle={toolHoverStyle()}
        disabled={!hasText() || !props.speech}
        onPress={() => props.speech?.toggle()}
      >
        <Icon
          icon={props.speech?.playing ? Square : Volume2}
          {...iconButtonGlyph({ size: 'sm' })}
        />
      </IconButton>
      <IconButton
        size="sm"
        accessibilityLabel={'复制' + props.label}
        hoverStyle={toolHoverStyle()}
        disabled={!hasText()}
        onPress={copy}
      >
        <Icon icon={Copy} {...iconButtonGlyph({ size: 'sm' })} />
      </IconButton>
      <View class="min-w-0 flex-1">
        <If when={hasText() && error()}>
          <Text role="alert" class="text-xs text-destructive">
            {error()}
          </Text>
        </If>
      </View>
      <If when={props.clear}>
        <IconButton
          size="sm"
          accessibilityLabel="清空原文"
          hoverStyle={toolHoverStyle()}
          disabled={props.clear?.disabled || !hasText()}
          onPress={() => {
            copyFailedFor.set(null);
            props.clear?.onPress();
          }}
        >
          <Icon icon={Eraser} {...iconButtonGlyph({ size: 'sm' })} />
        </IconButton>
      </If>
    </View>
  );
}
