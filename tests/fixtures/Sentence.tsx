import { mount, View } from 'nsh';

import { SentenceAnalysisView } from '../../src/components/SentenceAnalysisView';
import { sampleAnalysis } from '../../src/feature/sentence/sample';

function Sentence() {
  return (
    <View class="flex-1 bg-background p-2">
      <SentenceAnalysisView analysis={sampleAnalysis} />
    </View>
  );
}

mount(Sentence);
