import { Text, View } from 'nsh';

import { DictionaryEntryView } from '../../../../components/DictionaryEntryView';
import type { DictionaryEntry } from '../../../../feature/dictionary/entry';
import { programmingDictionaryPromptId } from '../../../../feature/settings/dictionary/config';

export const sampleWord = 'branches';

const daily: DictionaryEntry = {
  term: 'branch',
  phonetic: '/brɑːntʃ/',
  partOfSpeech: 'noun',
  translation: '树枝',
  definition: '树干上分出的部分。',
  example: 'The lower branches are heavy with snow.',
  exampleTranslation: '下面的树枝被积雪压弯了。',
  etymology: '源自古法语 branche，意为树枝。',
  synonyms: 'bough 通常指粗大的树枝，branch 泛指树枝。',
  difficulty: 'B1',
};

const programming: DictionaryEntry = {
  ...daily,
  translation: '代码分支',
  definition: '独立于主线的开发版本。',
  example: 'We merged the two branches after testing.',
  exampleTranslation: '测试完成后，我们合并了这两个分支。',
  etymology: 'branch 原指树枝，在版本控制中借指从主线分出的开发路线。',
  synonyms: 'fork 通常指仓库的独立副本，branch 通常在同一仓库内。',
  difficulty: '',
};

export function DictionarySample(props: { promptId?: string }) {
  const technical = () => props.promptId === programmingDictionaryPromptId;
  return (
    <View testID="dictionary-sample" class="gap-2">
      <View class="flex-row flex-wrap items-center justify-between gap-1">
        <Text class="text-sm font-semibold text-foreground">本地示例</Text>
        <Text class="text-xs text-muted-foreground">
          {technical() ? '编程英语' : '日常英语'}
        </Text>
      </View>
      <View class="rounded-lg border border-line bg-secondary p-2">
        <DictionaryEntryView
          entry={technical() ? programming : daily}
          word={sampleWord}
          pending={false}
        />
      </View>
    </View>
  );
}
