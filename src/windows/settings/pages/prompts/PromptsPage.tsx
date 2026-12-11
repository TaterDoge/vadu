import { Download, Eye, Plus, Upload } from 'lucide';
import { cleanup, signal, Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Item,
  ItemDescription,
  ItemSeparator,
  ItemTitle,
} from '@/components/ui/item';
import { toast } from '@/components/ui/toast';
import { colors } from '@/lib/ui/theme';

import { Settings } from '../../../../feature/settings';
import {
  builtinPrompts,
  defaultTranslationPrompts,
  type TranslationPrompt,
} from '../../../../feature/settings/prompts/config';
import {
  exportPromptJson,
  pickPromptJson,
} from '../../../../feature/settings/prompts/files';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { holdSettingsFocus } from '../../open';
import { PromptEditor } from './PromptEditor';

type Editor = { prompt?: TranslationPrompt; builtin?: boolean };

const toastId = 'prompt-toast';

export function PromptsPage() {
  const { ready, error, run } =
    useSettingsPage('无法访问提示词配置，请稍后重试。');
  const settings = () =>
    Settings.current()?.translationPrompts ?? defaultTranslationPrompts;
  const editor = signal<Editor | null>(null);
  const busy = signal(false);
  let mounted = true;

  cleanup(() => {
    mounted = false;
    toast.dismiss(toastId);
  });

  function showEditor(next: Editor | null) {
    if (busy()) return;
    error.set('');
    editor.set(next);
  }

  async function commit(action: () => Promise<unknown>, close = false) {
    if (busy()) return;
    busy.set(true);
    error.set('');
    try {
      if ((await run(action)) && close) editor.set(null);
    } finally {
      busy.set(false);
    }
  }

  function showSuccess(message: string) {
    if (mounted) {
      toast.success(message, { id: toastId, testID: toastId, duration: 3000 });
    }
  }

  async function importPrompts() {
    // 系统文件对话框会让主窗失焦，期间不能按失焦隐藏，否则对话框随窗口一起取消。
    const release = holdSettingsFocus();
    try {
      const json = await pickPromptJson();
      if (json === null) return;
      await Settings.importTranslationPrompts(json);
      showSuccess('已导入提示词。');
    } finally {
      release();
    }
  }

  async function exportPrompts() {
    const custom = settings().custom;
    // 空列表不调用原生导出，避免无反馈地进入忙碌态。
    if (!custom.length) {
      if (mounted) {
        toast.info('暂无可导出的自定义提示词，请先创建。', {
          id: toastId,
          testID: toastId,
          duration: 3000,
        });
      }
      return;
    }
    const name = await exportPromptJson(custom);
    showSuccess('已保存到下载目录：' + name);
  }

  return (
    <View testID="settings-prompts-page" class="gap-5">
      <View class="gap-3">
        <View class="flex-row flex-wrap items-center justify-between gap-3">
          <View class="gap-1">
            <Text
              role="header"
              accessibilityLevel={2}
              class="text-base font-semibold text-foreground"
            >
              翻译提示词
            </Text>
            <Text class="text-xs text-muted-foreground">
              用于手动、划词和 OCR 翻译。
            </Text>
          </View>
          <View class="flex-row flex-wrap gap-2">
            <Button
              testID="prompt-import"
              icon={Upload}
              variant="ghost"
              disabled={!ready() || busy()}
              onPress={() => void commit(importPrompts)}
            >
              导入 JSON
            </Button>
            <Button
              testID="prompt-export"
              icon={Download}
              variant="ghost"
              disabled={!ready() || busy()}
              onPress={() => void commit(exportPrompts)}
            >
              导出 JSON
            </Button>
            <Button
              testID="prompt-add"
              icon={Plus}
              disabled={!ready() || busy()}
              onPress={() => showEditor({})}
            >
              新建提示词
            </Button>
          </View>
        </View>
        <If when={error() && !editor()}>
          <Alert variant="destructive">
            <AlertDescription>{error()}</AlertDescription>
          </Alert>
        </If>
      </View>
      <If when={ready()}>
        <View role="group" accessibilityLabel="内置提示词" class="gap-2">
          <Text class="text-sm font-semibold text-foreground">内置</Text>
          <View class="overflow-hidden rounded-lg border border-line">
            <Each of={builtinPrompts} key={(item) => item.id}>
              {(item, index) => (
                <PromptRow
                  divided={index() > 0}
                  prompt={item()}
                  active={settings().activeId === item().id}
                  busy={busy()}
                  description={item().description}
                  builtin
                  onOpen={() => showEditor({ prompt: item(), builtin: true })}
                  onSelect={() =>
                    void commit(() =>
                      Settings.selectTranslationPrompt(item().id),
                    )
                  }
                />
              )}
            </Each>
          </View>
        </View>
        <View role="group" accessibilityLabel="自定义提示词" class="gap-2">
          <Text class="text-sm font-semibold text-foreground">我的提示词</Text>
          <If when={!settings().custom.length}>
            <Text class="text-xs leading-5 text-muted-foreground">
              新建提示词，或复制内置提示词后修改。
            </Text>
          </If>
          <If when={settings().custom.length > 0}>
            <View class="overflow-hidden rounded-lg border border-line">
              <Each of={settings().custom} key={(item) => item.id}>
                {(item, index) => (
                  <PromptRow
                    divided={index() > 0}
                    prompt={item()}
                    active={settings().activeId === item().id}
                    busy={busy()}
                    description={item().systemPrompt || item().prompt}
                    onOpen={() => showEditor({ prompt: item() })}
                    onSelect={() =>
                      void commit(() =>
                        Settings.selectTranslationPrompt(item().id),
                      )
                    }
                  />
                )}
              </Each>
            </View>
          </If>
        </View>
      </If>
      <If when={editor()}>
        <PromptEditor
          prompt={editor()?.prompt}
          builtin={editor()?.builtin}
          busy={busy()}
          error={error()}
          clearError={() => error.set('')}
          onClose={() => showEditor(null)}
          onSave={(draft, id) =>
            void commit(() => Settings.saveTranslationPrompt(draft, id), true)
          }
          onDelete={(id) =>
            void commit(() => Settings.removeTranslationPrompt(id), true)
          }
        />
      </If>
    </View>
  );
}

function PromptRow(props: {
  prompt: TranslationPrompt;
  description: string;
  active: boolean;
  busy: boolean;
  divided: boolean;
  builtin?: boolean;
  onOpen: () => void;
  onSelect: () => void;
}) {
  return (
    <>
      <If when={props.divided}>
        <ItemSeparator style={{ marginVertical: 0 }} />
      </If>
      <Item
        testID={'prompt-' + props.prompt.id}
        selectable={false}
        class="flex-wrap gap-2"
        style={{
          paddingVertical: 9,
          paddingHorizontal: 12,
          borderRadius: 0,
          borderWidth: 0,
          backgroundColor: props.active ? colors.muted : undefined,
        }}
      >
        <View class="min-w-0 flex-1 gap-1" style={{ flexBasis: 132 }}>
          <ItemTitle style={{ numberOfLines: 1, textOverflow: 'ellipsis' }}>
            {props.prompt.name}
          </ItemTitle>
          <ItemDescription
            style={{ numberOfLines: 1, textOverflow: 'ellipsis' }}
          >
            {props.description}
          </ItemDescription>
        </View>
        <View class="flex-row flex-wrap items-center gap-2">
          <If
            when={props.active}
            else={
              <Button
                variant="outline"
                size="sm"
                disabled={props.busy}
                accessibilityLabel={'使用' + props.prompt.name}
                onPress={props.onSelect}
              >
                使用
              </Button>
            }
          >
            <Text
              accessibilityLiveRegion="polite"
              class="rounded-md bg-accent px-2 py-1 text-xs text-foreground"
            >
              当前使用
            </Text>
          </If>
          <Button
            variant="outline"
            size="sm"
            icon={props.builtin ? Eye : undefined}
            disabled={props.busy}
            accessibilityLabel={
              (props.builtin ? '查看' : '编辑') + props.prompt.name
            }
            onPress={props.onOpen}
          >
            {props.builtin ? '查看' : '编辑'}
          </Button>
        </View>
      </Item>
    </>
  );
}
