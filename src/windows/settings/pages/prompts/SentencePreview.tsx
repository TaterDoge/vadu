import { cleanup, computed, effect, signal, Text, untracked, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonGlyph } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { createSentenceTask } from '../../../../api/sentence';
import { KubaiIcon } from '../../../../components/KubaiIcon';
import {
  SentenceAnalysisView,
  SentencePending,
} from '../../../../components/SentenceAnalysisView';
import { getLanguage } from '../../../../feature/language/catalog';
import { sampleAnalysis } from '../../../../feature/sentence/sample';
import { Settings } from '../../../../feature/settings';
import type { PromptTemplate } from '../../../../feature/settings/prompts/config';
import { SentenceSample } from './SentenceSample';
import { trialModels, TrialModelSelect } from './TrialModelSelect';

function seconds(ms: number) {
  return (ms / 1000).toFixed(2) + ' 秒';
}

export function SentencePreview(props: {
  draft: PromptTemplate;
  busy: boolean;
}) {
  const models = computed(trialModels);
  const selected = signal<string | null>(null);
  const choice = () => models().find((item) => item.value === selected());
  const target = () => Settings.current()!.general.defaultTargetLanguage;
  const text = signal(sampleAnalysis.text);
  const task = createSentenceTask();
  const pending = () => task.pending();
  const analysis = () => task.result();
  const error = () => task.error();
  const startIcon = KubaiIcon.interaction();
  const stopIcon = KubaiIcon.interaction();

  function reset() {
    task.reset();
  }

  effect(() => {
    props.draft;
    text();
    choice();
    cleanup(() => untracked(reset));
  });

  function analyze() {
    const item = choice();
    const source = text().trim();
    if (!item || !source || pending() || props.busy) return;
    task.start({
      profileId: item.profile.id,
      model: item.model,
      text: source,
      source: 'auto',
      target: target(),
      prompt: props.draft,
    });
  }

  return (
    <View testID="sentence-preview" class="gap-4">
      <View class="gap-2">
        <View class="flex-row flex-wrap items-center justify-between gap-1">
          <Text class="text-sm font-semibold text-foreground">模型试用</Text>
          <Text class="text-xs text-muted-foreground">
            {'自动检测 → ' + getLanguage(target()).title}
          </Text>
        </View>
        <If
          when={models().length}
          else={
            <Text class="text-xs leading-5 text-muted-foreground">
              在「服务商」中启用服务商并配置模型后，即可用当前模板试用。
            </Text>
          }
        >
          <TrialModelSelect
            value={selected()}
            disabled={props.busy}
            testID="sentence-preview-model"
            accessibilityLabel="试用服务商和模型"
            onValueChange={(value) => selected.set(value)}
          />
          <Input
            testID="sentence-preview-text"
            accessibilityLabel="试用原句"
            class="min-w-0"
            placeholder="输入一个句子"
            value={text()}
            onValueChange={(value) => text.set(value)}
            autoCorrect={false}
            readOnly={props.busy}
          />
          <View class="flex-row items-center gap-2">
            <If
              when={pending()}
              else={
                <Button
                  testID="sentence-preview-run"
                  variant="outline"
                  {...startIcon.events}
                  disabled={!choice() || !text().trim() || props.busy}
                  onPress={analyze}
                >
                  <KubaiIcon
                    name="play"
                    size={buttonGlyph('outline').size}
                    interaction={startIcon}
                    disabled={!choice() || !text().trim() || props.busy}
                  />
                  试用
                </Button>
              }
            >
              <Button
                variant="outline"
                {...stopIcon.events}
                onPress={reset}
                accessibilityLabel="停止试用"
              >
                <KubaiIcon
                  name="stop"
                  size={buttonGlyph('outline').size}
                  interaction={stopIcon}
                />
                停止
              </Button>
            </If>
          </View>
          <Text class="text-xs leading-4 text-muted-foreground">
            试用只发送原句和当前指令，无需保存模板。
          </Text>
        </If>
      </View>
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
      <If when={analysis()}>
        {(result) => (
          <View testID="sentence-preview-result" class="gap-2">
            <Text class="text-sm font-semibold text-foreground">试用结果</Text>
            <If when={task.timing()}>
              {(time) => (
                <Text
                  testID="sentence-preview-timing"
                  class="text-xs leading-4 text-muted-foreground"
                >
                  {`首段文本 ${seconds(time().firstText)} · 首条标注 ${seconds(time().firstMark)} · 总计 ${seconds(time().total)}`}
                </Text>
              )}
            </If>
            <SentenceAnalysisView analysis={result()} />
          </View>
        )}
      </If>
      <If when={pending() && !analysis()}>
        <SentencePending text={text().trim()} />
      </If>
      <If when={!pending() && !analysis() && !error()}>
        <SentenceSample />
      </If>
    </View>
  );
}
