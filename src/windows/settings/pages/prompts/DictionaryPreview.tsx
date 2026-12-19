import { Play, Square } from 'lucide';
import { cleanup, computed, effect, signal, Text, untracked, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';

import { DictionaryEntryView } from '../../../../components/DictionaryEntryView';
import { getLanguage } from '../../../../feature/language/catalog';
import { Settings } from '../../../../feature/settings';
import type { PromptTemplate } from '../../../../feature/settings/prompts/config';
import {
  createTranslationSession,
  type TranslationSession,
} from '../../../translate/translation-session';
import { DictionarySample, sampleWord } from './DictionarySample';

export function DictionaryPreview(props: {
  draft: PromptTemplate;
  promptId?: string;
  busy: boolean;
}) {
  const models = computed(() =>
    (Settings.current()?.profiles ?? [])
      .filter((profile) => profile.enabled && profile.translationEnabled)
      .flatMap((profile) =>
        profile.model.map((model) => ({
          value: profile.id + '/' + model,
          title: profile.name + ' · ' + model,
          profile,
          model,
        })),
      ),
  );
  const selected = signal<string | null>(null);
  const choice = () => models().find((item) => item.value === selected());
  const target = () => Settings.current()!.general.defaultTargetLanguage;
  const word = signal(sampleWord);
  const session = signal<TranslationSession | null>(null);
  const pending = () => session()?.pending() ?? false;

  function reset() {
    session()?.cancel();
    session.set(null);
  }

  effect(() => {
    props.draft;
    word();
    choice();
    cleanup(() => untracked(reset));
  });

  function lookup() {
    const item = choice();
    const text = word().trim();
    if (!item || !text || pending() || props.busy) return;
    const next = createTranslationSession(item.profile);
    next.selectModel(item.model, () => undefined);
    session.set(next);
    next.submit({
      action: 'dictionary',
      dictionaryPrompt: props.draft,
      source: 'auto',
      target: target(),
      text,
    });
  }

  return (
    <View testID="dictionary-preview" class="gap-4">
      <View class="gap-2">
        <View class="flex-row flex-wrap items-center justify-between gap-1">
          <Text class="text-sm font-semibold text-foreground">模型试查</Text>
          <Text class="text-xs text-muted-foreground">
            {'自动检测 → ' + getLanguage(target()).title}
          </Text>
        </View>
        <If
          when={models().length}
          else={
            <Text class="text-xs leading-5 text-muted-foreground">
              在「服务商」中启用服务商并配置模型后，即可用当前模板试查。
            </Text>
          }
        >
          <Select
            value={selected()}
            placeholder="选择服务商和模型"
            disabled={props.busy}
            onValueChange={(value) => selected.set(value)}
          >
            <SelectTrigger
              testID="dictionary-preview-model"
              accessibilityLabel="试查服务商和模型"
              style={{ width: '100%' }}
            />
            <SelectContent cover={false}>
              <Each of={models()}>
                {(item) => (
                  <SelectItem value={item().value}>{item().title}</SelectItem>
                )}
              </Each>
            </SelectContent>
          </Select>
          <View class="flex-row items-center gap-2">
            <Input
              testID="dictionary-preview-word"
              accessibilityLabel="试查词语"
              class="min-w-0 flex-1"
              placeholder="输入单词或短语"
              value={word()}
              onValueChange={(value) => word.set(value)}
              autoCorrect={false}
              readOnly={props.busy}
            />
            <If
              when={pending()}
              else={
                <Button
                  testID="dictionary-preview-run"
                  variant="outline"
                  icon={Play}
                  disabled={!choice() || !word().trim() || props.busy}
                  onPress={lookup}
                >
                  试查
                </Button>
              }
            >
              <Button
                variant="outline"
                icon={Square}
                onPress={reset}
                accessibilityLabel="停止试查"
              >
                停止
              </Button>
            </If>
          </View>
          <Text class="text-xs leading-4 text-muted-foreground">
            试查会将词语和当前指令发送给所选服务商，无需保存模板。
          </Text>
        </If>
      </View>
      <If
        when={session()}
        else={<DictionarySample promptId={props.promptId} />}
      >
        <View class="gap-2" testID="dictionary-preview-result">
          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-sm font-semibold text-foreground">试查结果</Text>
            <Button size="sm" variant="ghost" onPress={reset}>
              返回示例
            </Button>
          </View>
          <If when={session()?.error()}>
            <Alert variant="destructive">
              <AlertDescription>{session()?.error()}</AlertDescription>
            </Alert>
          </If>
          <If when={pending() || session()?.entry().definition}>
            <View class="rounded-lg border border-line bg-secondary p-2">
              <DictionaryEntryView
                entry={session()?.entry() ?? {}}
                word={word().trim()}
                pending={pending()}
              />
            </View>
          </If>
        </View>
      </If>
    </View>
  );
}
