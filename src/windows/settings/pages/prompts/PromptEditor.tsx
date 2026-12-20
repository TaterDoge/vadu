import { signal, Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SheetDescription } from '@/components/ui/sheet';

import {
  originalMessage,
  type PromptDraft,
  promptNameLimit,
  type TranslationPrompt,
} from '../../../../feature/settings/prompts/config';
import { DictionaryFields } from './DictionaryFields';
import { DictionaryPreview } from './DictionaryPreview';
import { PromptSheet } from './PromptSheet';
import { PromptTemplateField } from './PromptTemplateField';
import { SentencePreview } from './SentencePreview';

const examples = {
  dictionary: '例如：优先解释日常生活中的常用义。',
  sentence: '例如：重点标注省略、倒装和嵌套从句。',
  translation: '例如：保留代码和命令行参数，术语前后一致。',
};

export function PromptEditor(props: {
  prompt?: TranslationPrompt;
  builtin?: boolean;
  kind: 'translation' | 'dictionary' | 'sentence';
  busy: boolean;
  error: string;
  clearError: () => void;
  onClose: () => void;
  onSave: (draft: PromptDraft, id: string | null) => void;
  onDelete: (id: string) => void;
}) {
  const original = props.prompt;
  const dictionary = props.kind === 'dictionary';
  const sentence = props.kind === 'sentence';
  const draft = signal<PromptDraft>({
    name: original?.name ?? '',
    systemPrompt: original?.systemPrompt ?? '',
    prompt: original?.prompt ?? originalMessage,
  });
  const copying = signal(false);
  const deleting = signal(false);
  const preview = () => props.builtin === true && !copying();
  const readonly = () => preview() || props.busy;
  const existing = original && !props.builtin ? original : null;
  const title = () => {
    const noun = sentence ? '长难句模板' : dictionary ? '词典模板' : '提示词';
    if (deleting()) return '删除' + noun;
    if (preview()) return '查看' + noun;
    if (existing) return '编辑' + noun;
    return '新建' + noun;
  };

  function edit(field: keyof PromptDraft, value: string) {
    props.clearError();
    draft.update((current) => ({ ...current, [field]: value }));
  }

  const actions = () => (
    <>
      <If
        when={deleting()}
        else={
          <>
            <If when={existing}>
              <Button
                testID="prompt-delete"
                variant="ghost"
                style={{ marginRight: 'auto' }}
                disabled={props.busy}
                onPress={() => {
                  props.clearError();
                  deleting.set(true);
                }}
              >
                删除
              </Button>
            </If>
            <Button
              testID="prompt-cancel"
              variant="outline"
              disabled={props.busy}
              onPress={props.onClose}
            >
              {preview() ? '关闭' : '取消'}
            </Button>
            <If
              when={preview()}
              else={
                <Button
                  testID="prompt-save"
                  pending={props.busy}
                  onPress={() => props.onSave(draft(), existing?.id ?? null)}
                >
                  保存
                </Button>
              }
            >
              <Button
                testID="prompt-duplicate"
                onPress={() => {
                  edit(
                    'name',
                    (draft().name + ' 副本').slice(0, promptNameLimit),
                  );
                  copying.set(true);
                }}
              >
                复制并编辑
              </Button>
            </If>
          </>
        }
      >
        <Button
          accessibilityLabel="取消删除"
          variant="outline"
          disabled={props.busy}
          onPress={() => {
            props.clearError();
            deleting.set(false);
          }}
        >
          取消
        </Button>
        <Button
          testID="prompt-confirm-delete"
          variant="destructive"
          pending={props.busy}
          onPress={() => {
            if (existing) props.onDelete(existing.id);
          }}
        >
          确认删除
        </Button>
      </If>
    </>
  );

  return (
    <PromptSheet
      title={title()}
      wide={(dictionary || sentence) && !deleting()}
      busy={props.busy}
      onClose={props.onClose}
      actions={actions()}
    >
      <If when={props.error}>
        <Alert variant="destructive">
          <AlertDescription>{props.error}</AlertDescription>
        </Alert>
      </If>
      <If when={!deleting()}>
        <View class="flex-row flex-wrap items-start gap-5">
          <View class="min-w-0 shrink grow gap-4" style={{ flexBasis: 340 }}>
            <View class="gap-1.5">
              <Text class="text-sm font-medium text-foreground">名称</Text>
              <Input
                testID="prompt-name"
                accessibilityLabel="提示词名称"
                value={draft().name}
                onValueChange={(value) => edit('name', value)}
                maxLength={promptNameLimit}
                readOnly={readonly()}
                placeholder={
                  dictionary
                    ? '例如：医学英语'
                    : sentence
                      ? '例如：长难句拆解'
                      : '例如：技术文档'
                }
              />
            </View>
            <PromptTemplateField
              id="prompt-system"
              class={dictionary ? 'h-28' : 'h-48'}
              label="附加系统指令"
              value={draft().systemPrompt}
              onChange={(value) => edit('systemPrompt', value)}
              readonly={readonly()}
              placeholder={
                preview() ? '沿用 Vadu 的内置规则。' : examples[props.kind]
              }
              hint="可选"
            />
            <PromptTemplateField
              id="prompt-message"
              class={dictionary ? 'h-20' : 'h-28'}
              label="用户消息"
              value={draft().prompt}
              onChange={(value) => edit('prompt', value)}
              readonly={readonly()}
              allowInput
              hint="须保留一次 {{input}}"
            />
            <If when={sentence}>
              <Text class="text-xs leading-5 text-muted-foreground">
                模板可调整讲解重点和详略。Vadu
                固定标注格式，按原句定位主干、从句和修饰关系。省略还原只在解释中显示。
              </Text>
            </If>
            <If when={dictionary}>
              <DictionaryFields />
            </If>
          </View>
          <If when={dictionary}>
            <View class="min-w-0 shrink grow" style={{ flexBasis: 320 }}>
              <DictionaryPreview
                draft={draft()}
                promptId={original?.id}
                busy={props.busy}
              />
            </View>
          </If>
          <If when={sentence}>
            <View class="min-w-0 shrink grow" style={{ flexBasis: 320 }}>
              <SentencePreview draft={draft()} busy={props.busy} />
            </View>
          </If>
        </View>
      </If>
      <If when={deleting()}>
        <SheetDescription>
          {dictionary
            ? `删除「${existing?.name ?? ''}」？如果它正在使用，下一次查词将使用日常英语。`
            : sentence
              ? `删除「${existing?.name ?? ''}」？如果它正在使用，下一次长难句分析将使用内置模板。`
              : `删除「${existing?.name ?? ''}」？如果它正在使用，下一次翻译将使用标准翻译。`}
        </SheetDescription>
      </If>
    </PromptSheet>
  );
}
