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
import { PromptSheet } from './PromptSheet';
import { PromptTemplateField } from './PromptTemplateField';

export function PromptEditor(props: {
  prompt?: TranslationPrompt;
  builtin?: boolean;
  busy: boolean;
  error: string;
  clearError: () => void;
  onClose: () => void;
  onSave: (draft: PromptDraft, id: string | null) => void;
  onDelete: (id: string) => void;
}) {
  const original = props.prompt;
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
    if (deleting()) return '删除提示词';
    if (preview()) return '查看提示词';
    if (existing) return '编辑提示词';
    return '新建提示词';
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
        <View class="gap-1.5">
          <Text class="text-sm font-medium text-foreground">名称</Text>
          <Input
            testID="prompt-name"
            accessibilityLabel="提示词名称"
            value={draft().name}
            onValueChange={(value) => edit('name', value)}
            maxLength={promptNameLimit}
            readOnly={readonly()}
            placeholder="例如：技术文档"
          />
        </View>
        <PromptTemplateField
          id="prompt-system"
          class="h-48"
          label="附加系统指令"
          value={draft().systemPrompt}
          onChange={(value) => edit('systemPrompt', value)}
          readonly={readonly()}
          placeholder={
            preview()
              ? '沿用 Vadu 的标准翻译规则。'
              : '例如：保留代码和命令行参数，术语前后一致。'
          }
          hint="可选"
        />
        <PromptTemplateField
          id="prompt-message"
          class="h-28"
          label="用户消息"
          value={draft().prompt}
          onChange={(value) => edit('prompt', value)}
          readonly={readonly()}
          allowInput
          hint="须保留一次 {{input}}"
        />
      </If>
      <If when={deleting()}>
        <SheetDescription>{`删除「${existing?.name ?? ''}」？如果它正在使用，下一次翻译将使用标准翻译。`}</SheetDescription>
      </If>
    </PromptSheet>
  );
}
