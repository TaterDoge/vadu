import { Text, View } from 'nsh';

import { Spinner } from '@/components/ui/spinner';
import { colors } from '@/lib/ui/theme';
import { KubaiIcon } from '@/src/components/KubaiIcon';

import { LanguagePicker } from '../../../components/LanguagePicker';
import {
  getLanguage,
  isLanguage,
  languages,
} from '../../../feature/language/catalog';
import { useTranslationWorkspace } from '../translation-workspace';

export function TranslationLanguages() {
  const {
    input,
    languages: selection,
    translation,
    recognizing,
  } = useTranslationWorkspace();
  const detecting = () =>
    !!input.source().trim() && selection.detected() === undefined;

  function sourceTitle() {
    if (recognizing()) return '正在识别…';
    if (detecting()) return '正在识别';
    const detected = selection.detected();
    if (detected) return `识别为${getLanguage(detected).title}`;
    return input.source().trim() ? '未识别语言' : '自动检测';
  }

  return (
    <View
      class="min-w-0 shrink flex-row items-center gap-2 pl-1"
      focusable={false}
    >
      <View
        testID="translation-detection"
        class="shrink-0 flex-row items-center gap-1"
        focusable={false}
        accessibilityLiveRegion="polite"
      >
        <Text class="text-xs text-muted-foreground">{sourceTitle()}</Text>
        <If when={recognizing() || detecting()}>
          <Spinner
            size="sm"
            tint={colors.mutedForeground}
            role="progressbar"
            accessibilityLabel={recognizing() ? '正在识别原文' : '正在识别语言'}
          />
        </If>
      </View>

      <KubaiIcon name="arrow-right" size={12} primary={colors.primaryInk} />

      <LanguagePicker
        variant="toolbar"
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
