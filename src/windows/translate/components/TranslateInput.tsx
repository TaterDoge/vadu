import { View } from 'nsh';

import { Input } from '@/components/ui/input';
import { colors } from '@/lib/ui/theme';

import { useTranslationWorkspace } from '../translation-workspace';
import { TranslateTextToolbar } from './TranslateTextToolbar';
import { TranslationLanguages } from './TranslationLanguages';

export function TranslateInput() {
  const { input, translation } = useTranslationWorkspace();

  return (
    <View
      testID="translation-source-panel"
      class="shrink-0 rounded-md border border-transparent bg-muted pb-1"
      focusable={false}
      focusWithinStyle={{ borderColor: colors.border }}
    >
      <Input
        variant="ghost"
        // 原文编辑区与工具栏共用外层焦点边框；静止时也去掉描边，否则失焦时
        // 描边宽度先恢复、颜色仍在过渡，会闪一下焦点边框。
        focusStyle={{ borderColor: 'transparent', outlineWidth: 0 }}
        ref={input.setRef}
        onPress={input.focus}
        onSelectionChange={({ start, end }) =>
          translation.selectText('source', input.source().slice(start, end))
        }
        value={input.source()}
        onValueChange={(value) => input.change(value)}
        submitBehavior="submit"
        onSubmit={({ text }) => translation.submit(text)}
        readOnly={translation.pending()}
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
        value={input.source()}
        label="原文"
        languages={<TranslationLanguages />}
        speech={input.speech()}
        clear={{
          disabled: !input.source().trim() && !translation.hasResults(),
          onPress: input.clear,
        }}
      />
    </View>
  );
}
