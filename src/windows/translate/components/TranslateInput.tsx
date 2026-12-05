import { type InputRef, View } from 'nsh';

import { Input } from '@/components/ui/input';
import { colors } from '@/lib/ui/theme';

import { useTranslationWorkspace } from '../translation-workspace';
import { TranslateTextToolbar } from './TranslateTextToolbar';

export function TranslateInput() {
  const {
    setInputRef,
    source,
    pending,
    hasResults,
    recognizing,
    sourceSpeech,
    changeSource,
    clearResults,
    submit,
  } = useTranslationWorkspace();
  let input: InputRef | undefined;

  function clearSource() {
    changeSource('');
    clearResults();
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
          setInputRef(node);
        }}
        value={source()}
        onChange={({ value }) => changeSource(value)}
        submitBehavior="submit"
        onSubmit={({ text }) => submit(text)}
        readonly={pending()}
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
        value={source()}
        label="原文"
        recognizing={recognizing()}
        speech={sourceSpeech()}
        clear={{
          disabled: pending() || (!source().trim() && !hasResults()),
          onPress: clearSource,
        }}
      />
    </View>
  );
}
