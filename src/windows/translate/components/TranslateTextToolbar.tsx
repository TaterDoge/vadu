import { cleanup, Clipboard, type JSX, signal, Text, View } from 'nsh';

import { Spinner } from '@/components/ui/spinner';
import { alpha, colors, feedback } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../components/KubaiIcon';
import type { SpeechControls } from '../hooks/use-translation-speech';

// Gallery 的默认悬停色与灰底面板同色。
export const toolHoverStyle = () => ({
  backgroundColor: alpha(colors.foreground, 0.05),
});

export function TranslateTextToolbar(props: {
  value: string;
  label: '原文' | '译文';
  children?: JSX.Element;
  recognizing?: boolean;
  speech?: SpeechControls;
  clear?: { disabled: boolean; onPress: () => void };
}) {
  const copyFailedFor = signal<string | null>(null);
  const copiedFor = signal<string | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  let copyVersion = 0;
  cleanup(resetCopyFeedback);
  const copied = () => copiedFor() === props.value;
  const background = () =>
    props.label === '原文' ? colors.muted : colors.secondary;
  const hasText = () => !!props.value.trim();
  const error = () =>
    copyFailedFor() === props.value
      ? '复制' + props.label + '失败'
      : props.speech?.failed
        ? '朗读' + props.label + '失败'
        : '';

  function resetCopyFeedback() {
    copyVersion++;
    clearTimeout(copiedTimer);
    copyFailedFor.set(null);
    copiedFor.set(null);
  }

  async function copy() {
    const version = ++copyVersion;
    const text = props.value;
    let outcome: Awaited<ReturnType<typeof Clipboard.writeText>>;
    try {
      outcome = await Clipboard.writeText(text);
    } catch {
      outcome = 'failed';
    }
    if (version !== copyVersion) return;
    clearTimeout(copiedTimer);
    if (outcome === 'failed') {
      copyFailedFor.set(text);
      copiedFor.set(null);
    } else {
      copyFailedFor.set(null);
      copiedFor.set(text);
      copiedTimer = setTimeout(() => copiedFor.set(null), 1500);
    }
  }

  return (
    <View class="mx-1 shrink-0 flex-row items-center gap-1" focusable={false}>
      <KubaiIcon.Button
        background={background()}
        name={props.speech?.playing ? 'stop' : 'volume-1'}
        size="sm"
        accessibilityLabel={
          (props.speech?.playing ? '停止朗读' : '朗读') + props.label
        }
        hoverStyle={toolHoverStyle()}
        disabled={!hasText() || !props.speech}
        onPress={() => props.speech?.toggle()}
      />
      <KubaiIcon.Button
        background={background()}
        name={copied() ? 'circle-check' : 'copy'}
        primary={copied() ? colors.success : colors.primaryInk}
        size="sm"
        accessibilityLabel={(copied() ? '已复制' : '复制') + props.label}
        hoverStyle={toolHoverStyle()}
        disabled={!hasText()}
        onPress={() => void copy()}
      />
      <View class="min-w-0 flex-1">
        <If when={props.recognizing}>
          <View
            class="flex-row items-center gap-1 px-1"
            role="progressbar"
            accessibilityLabel="正在识别原文"
          >
            <Spinner size="sm" tint={colors.mutedForeground} />
            <Text class="text-xs text-muted-foreground">正在识别…</Text>
          </View>
        </If>
        <If when={!props.recognizing && hasText() && error()}>
          <Text role="alert" class="text-xs text-destructive">
            {error()}
          </Text>
        </If>
      </View>
      <If when={props.clear}>
        <KubaiIcon.Button
          background={background()}
          name="circle-x"
          size="sm"
          accessibilityLabel={`清空${props.label}`}
          hoverStyle={toolHoverStyle()}
          // 原文为空时与复制按钮同样淡化，仍可点击清除剩余译文。
          style={
            !hasText()
              ? { opacity: feedback.disabled.contentOpacity }
              : undefined
          }
          disabled={props.clear?.disabled}
          onPress={() => {
            resetCopyFeedback();
            props.clear?.onPress();
          }}
        />
      </If>
      {props.children}
    </View>
  );
}
