import { type InputRef, View } from 'nsh';

import { Input } from '@/components/ui/input';
import { colors } from '@/lib/ui/theme';

import type { SpeechControls } from '../hooks/use-translation-speech';
import { TranslateTextToolbar } from './TranslateTextToolbar';

export function TranslateInput(props: {
  inputRef: (node: InputRef) => void;
  value: string;
  readonly: boolean;
  hasResults: boolean;
  recognizing: boolean;
  speech?: SpeechControls;
  onChange: (value: string) => void;
  onClear: () => void;
  onSubmit: (text: string) => void;
}) {
  let input: InputRef | undefined;

  function clearSource() {
    props.onChange('');
    props.onClear();
    input?.focus();
  }

  return (
    <View
      testID="translation-source-panel"
      class="shrink-0 rounded-md border border-transparent bg-muted pb-1"
      focusWithinStyle={{ borderColor: colors.border }}
    >
      <Input
        variant="ghost"
        // 原文编辑区与工具栏共用外层焦点边框；静止时也去掉描边，否则失焦时
        // 描边宽度先恢复、颜色仍在过渡，会闪一下焦点边框。
        focusStyle={{ borderColor: 'transparent', outlineWidth: 0 }}
        ref={(node) => {
          input = node;
          props.inputRef(node);
        }}
        value={props.value}
        onChange={({ value }) => props.onChange(value)}
        submitBehavior="submit"
        onSubmit={({ text }) => props.onSubmit(text)}
        readonly={props.readonly}
        maxLength={50_000}
        testID="translation-source-input"
        accessibilityLabel="原文"
        multiline
        // 限制输入测量高度，长原文在输入框内滚动。
        grow={8}
        placeholder="输入原文，按回车翻译…"
        autoFocus
        autoCorrect={false}
        style={{ minHeight: 80, maxHeight: 400, outlineWidth: 0 }}
      />
      <TranslateTextToolbar
        value={props.value}
        label="原文"
        recognizing={props.recognizing}
        speech={props.speech}
        clear={{
          disabled:
            props.readonly || (!props.value.trim() && !props.hasResults),
          onPress: clearSource,
        }}
      />
    </View>
  );
}
