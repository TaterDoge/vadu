import { Text, View } from 'nsh';

import { SentenceAnalysisView } from '../../../../components/SentenceAnalysisView';
import { sampleAnalysis } from '../../../../feature/sentence/sample';

export function SentenceSample() {
  return (
    <View testID="sentence-sample" class="gap-2">
      <View class="flex-row flex-wrap items-center justify-between gap-1">
        <Text class="text-sm font-semibold text-foreground">本地示例</Text>
        <Text class="text-xs text-muted-foreground">长难句分析</Text>
      </View>
      <View class="rounded-lg border border-line bg-secondary p-2">
        <SentenceAnalysisView analysis={sampleAnalysis} />
        <Text class="px-2 pb-1 text-sm leading-5 text-muted-foreground">
          委员会推迟了原定上周作出的决定，理由是担心该提案如果仓促实施，可能损害公众信任。
        </Text>
      </View>
    </View>
  );
}
