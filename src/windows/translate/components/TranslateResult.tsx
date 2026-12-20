import { CircleAlert, RotateCw } from 'lucide';
import { effect, Text, untracked, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { RowGroup } from '@/lib/ui/rows';
import { colors } from '@/lib/ui/theme';

import {
  SentenceAnalysisView,
  SentencePending,
} from '../../../components/SentenceAnalysisView';
import { isSentenceInput } from '../../../feature/sentence/analysis';
import type { TranslationSession } from '../translation-session';
import { useTranslationWorkspace } from '../translation-workspace';
import { DictionaryResult } from './DictionaryResult';
import { Pronunciation } from './Pronunciation';
import { StreamingTextView } from './StreamingTextView';
import { TranslateTextToolbar } from './TranslateTextToolbar';
import { TranslationResultHeader } from './TranslationResultHeader';

export function TranslateResult(props: { session: TranslationSession }) {
  // 卡片按 Profile ID 挂载；重排和保存时复用会话及其内部信号。
  const session = props.session;
  const { speech, translation, input } = useTranslationWorkspace();
  const value = () =>
    session.dictionary()
      ? (session.entry().definition ?? '')
      : session.result();
  const canSubmit = () => !session.pending() && !!input.source().trim();
  const { sentence, showAnalysis } = session;
  const canAnalyze = () =>
    !session.pending() &&
    !session.dictionary() &&
    !session.error() &&
    !session.cancelled() &&
    !!session.result() &&
    isSentenceInput(session.input()?.text ?? '');
  const profile = session.profile;
  const id = profile().id;
  const summary = () =>
    session.pending() ? '正在翻译…' : session.unavailable() || '翻译结果';
  // 折叠状态随会话保留，清空原文时由 clear 收起。
  const open = session.open;

  effect(() => {
    if (session.pending()) open.set(true);
  });

  effect(() => {
    session.input();
    untracked(() => speech.stop(id));
  });

  return (
    <Card
      testID={`translation-result-${id}`}
      role="region"
      accessibilityLabel={profile().name + '翻译结果'}
      focusable={false}
      style={{
        backgroundColor: colors.secondary,
        paddingVertical: 0,
        gap: 0,
        flexShrink: 0,
      }}
    >
      <RowGroup>
        <Collapsible
          open={open()}
          onOpenChange={(next) => {
            open.set(next);
            if (!next) speech.stop(id);
          }}
        >
          <CollapsibleTrigger
            chevron="down"
            class="bg-muted"
            // 标题行贴合卡片边缘，逐边覆盖列表行的纵向内边距。
            style={{ marginHorizontal: 0, paddingTop: 4, paddingBottom: 4 }}
            accessibilityLabel={profile().name + '翻译内容'}
          >
            <TranslationResultHeader session={session} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <View class="gap-1 px-2 py-1" focusable={false}>
              <If when={session.error()}>
                <Alert variant="destructive" icon={CircleAlert}>
                  <AlertDescription>{session.error()}</AlertDescription>
                </Alert>
              </If>
              <If when={session.cancelled()}>
                <Text class="text-xs text-muted-foreground">
                  {session.dictionary() ? '已取消查词' : '已取消翻译'}
                </Text>
              </If>
              <If when={session.classifying()}>
                <Text class="text-sm leading-5 text-muted-foreground">
                  正在判断翻译模式…
                </Text>
              </If>
              <If when={showAnalysis()}>
                <If when={sentence.pending() && !sentence.result()}>
                  <SentencePending text={session.input()?.text ?? ''} />
                </If>
                <If when={sentence.error()}>
                  <Alert variant="destructive" icon={CircleAlert}>
                    <AlertDescription>{sentence.error()}</AlertDescription>
                  </Alert>
                </If>
                <If when={sentence.result()}>
                  {(analysis) => (
                    <SentenceAnalysisView
                      analysis={analysis()}
                      onRetry={session.analyze}
                      actions={
                        <Pronunciation
                          session={session}
                          label="原句"
                          text={analysis().text}
                        />
                      }
                    />
                  )}
                </If>
              </If>
              <If when={session.dictionary()}>
                <DictionaryResult session={session} />
              </If>
              <If
                when={
                  !session.classifying() &&
                  !session.dictionary() &&
                  (session.result() ||
                    (!session.error() && !session.cancelled()))
                }
              >
                <StreamingTextView
                  testID={`translation-result-text-${id}`}
                  selectable
                  class={`text-sm leading-5 ${session.result() ? 'text-foreground' : 'text-muted-foreground'}`}
                  markdown={session.result() || summary()}
                  streaming={session.pending()}
                  options={{
                    streaming: session.pending(),
                    // 译文必须按源行显示，Markdown 默认会把单个换行折成空格。
                    preserveLineBreaks: true,
                  }}
                />
              </If>
            </View>
            <View class="-mb-2" focusable={false}>
              <TranslateTextToolbar
                value={value()}
                label={session.dictionary() ? '释义' : '译文'}
                speech={speech.controls(id, value(), session.language())}
              >
                <If when={canAnalyze()}>
                  <Button
                    variant="ghost"
                    size="sm"
                    testID={'sentence-action-' + id}
                    onPress={() => {
                      if (sentence.pending()) {
                        sentence.reset();
                        showAnalysis.set(false);
                      } else if (sentence.result())
                        showAnalysis.update((shown) => !shown);
                      else session.analyze();
                    }}
                  >
                    {sentence.pending()
                      ? '停止分析'
                      : sentence.error()
                        ? '重新分析'
                        : sentence.result() && showAnalysis()
                          ? '收起分析'
                          : '分析原句'}
                  </Button>
                </If>
                <If when={session.input()}>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    icon={RotateCw}
                    accessibilityLabel="重新生成"
                    disabled={!canSubmit()}
                    onPress={() => translation.resubmit(session)}
                  />
                </If>
              </TranslateTextToolbar>
            </View>
          </CollapsibleContent>
        </Collapsible>
      </RowGroup>
    </Card>
  );
}
