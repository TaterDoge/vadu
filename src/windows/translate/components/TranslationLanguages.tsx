import { ArrowRight } from 'lucide';
import { View } from 'nsh';

import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import { LanguagePicker } from '../../../components/LanguagePicker';
import { isLanguage, languages } from '../../../languages';
import { useTranslationWorkspace } from '../translation-workspace';

export function TranslationLanguages() {
  const {
    languagePicker,
    setLanguagePicker,
    detection,
    target,
    pending,
    selectSource,
    selectTarget,
  } = useTranslationWorkspace();
  return (
    <View class="shrink-0 flex-row items-center gap-2">
      <LanguagePicker
        open={languagePicker() === 'source'}
        onOpenChange={(open) => setLanguagePicker('source', open)}
        items={detection.items()}
        value={detection.sourceLanguage()}
        onChange={(value) => {
          if (value === 'auto' || isLanguage(value)) selectSource(value);
        }}
        disabled={pending()}
        testID="translation-source-language"
        accessibilityLabel="源语言"
      />
      <Icon icon={ArrowRight} size={14} tint={colors.mutedForeground} />
      <LanguagePicker
        open={languagePicker() === 'target'}
        onOpenChange={(open) => setLanguagePicker('target', open)}
        items={languages}
        value={target()}
        onChange={(value) => {
          if (isLanguage(value)) selectTarget(value);
        }}
        disabled={pending()}
        testID="translation-language"
        accessibilityLabel="目标语言"
      />
    </View>
  );
}
