import { View } from 'nsh';

import { colors } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../components/KubaiIcon';
import { LanguagePicker } from '../../../components/LanguagePicker';
import { isLanguage, languages } from '../../../feature/language/catalog';
import { useTranslationWorkspace } from '../translation-workspace';

export function TranslationLanguages() {
  const { languages: selection, translation } = useTranslationWorkspace();
  return (
    <View class="shrink-0 flex-row items-center gap-2" focusable={false}>
      <LanguagePicker
        items={selection.sourceItems()}
        value={selection.source()}
        onChange={(value) => {
          if (value === 'auto' || isLanguage(value))
            selection.selectSource(value);
        }}
        disabled={translation.pending()}
        testID="translation-source-language"
        accessibilityLabel="源语言"
      />
      <View testID="translation-language-arrow" focusable={false}>
        <KubaiIcon
          name="arrow-right"
          size={14}
          primary={colors.mutedForeground}
        />
      </View>
      <LanguagePicker
        items={languages}
        value={selection.target()}
        onChange={(value) => {
          if (isLanguage(value)) selection.selectTarget(value);
        }}
        disabled={translation.pending()}
        testID="translation-language"
        accessibilityLabel="目标语言"
      />
    </View>
  );
}
