import { ArrowRight } from 'lucide';
import { View } from 'nsh';

import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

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
        <Icon icon={ArrowRight} size={14} tint={colors.mutedForeground} />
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
