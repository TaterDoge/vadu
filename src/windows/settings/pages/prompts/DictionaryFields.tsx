import { Text, View } from 'nsh';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Separator } from '@/components/ui/separator';

import type { DictionaryEntry } from '../../../../feature/dictionary/entry';

const fields = {
  term: ['词条', '原文中的词或它的基本形式。'],
  phonetic: ['音标', '英语标注国际音标，汉语标注拼音。'],
  partOfSpeech: ['词性', '用英文标注词性，如 noun、verb。'],
  translation: ['译文', '用目标语言给出一个对应的单词或短语。'],
  definition: ['释义', '用目标语言解释最符合指令的一个义项。'],
  example: ['例句', '用原文语言造句。浮窗会加粗匹配的词形。'],
  exampleTranslation: ['例句翻译', '只翻译上面的例句。'],
  etymology: ['词源', '简述有据可查的词源，来源有争议时留空。'],
  synonyms: ['近义词', '列出一到两个近义词，说明用法差异。'],
  difficulty: ['难度', '按 CEFR 估计语言等级，从 A1 到 C2。'],
} satisfies Record<keyof DictionaryEntry, [string, string]>;

export function DictionaryFields() {
  return (
    <View class="rounded-lg border border-line p-2">
      <Collapsible>
        <CollapsibleTrigger testID="dictionary-fields" chevron="down">
          词典输出字段（10 项）
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Text class="text-xs leading-5 text-muted-foreground">
            Vadu 固定使用以下文本字段。词条、译文和释义必填，其他字段可留空。
          </Text>
          {Object.entries(fields).map(([name, [label, description]]) => (
            <View class="gap-1.5">
              <Separator />
              <View class="flex-row flex-wrap items-baseline gap-2">
                <Text class="text-sm font-medium text-foreground">{label}</Text>
                <Text class="font-mono text-xs text-muted-foreground">
                  {name}
                </Text>
              </View>
              <Text class="text-xs leading-4 text-muted-foreground">
                {description}
              </Text>
            </View>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </View>
  );
}
