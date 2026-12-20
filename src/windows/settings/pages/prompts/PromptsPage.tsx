import { Download, Eye, Plus, Upload } from 'lucide';
import { cleanup, signal, Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Item,
  ItemDescription,
  ItemSeparator,
  ItemTitle,
} from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { colors } from '@/lib/ui/theme';

import { Settings } from '../../../../feature/settings';
import {
  builtinDictionaryPrompts,
  defaultDictionarySettings,
} from '../../../../feature/settings/dictionary/config';
import {
  builtinPrompts,
  defaultTranslationPrompts,
  type TranslationPrompt,
} from '../../../../feature/settings/prompts/config';
import {
  exportPromptJson,
  pickPromptJson,
} from '../../../../feature/settings/prompts/files';
import {
  builtinSentencePrompts,
  defaultSentencePrompts,
} from '../../../../feature/settings/sentence/config';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { holdSettingsFocus } from '../../open';
import { DictionarySample } from './DictionarySample';
import { PromptEditor } from './PromptEditor';
import { SentenceSample } from './SentenceSample';

const sections = {
  translation: {
    title: '翻译提示词',
    noun: '提示词',
    addId: 'prompt-add',
    description: '用于手动、划词和 OCR 翻译。',
    builtin: builtinPrompts,
    select: Settings.selectTranslationPrompt,
    save: Settings.saveTranslationPrompt,
    remove: Settings.removeTranslationPrompt,
  },
  dictionary: {
    title: '词典模板',
    noun: '词典模板',
    addId: 'dictionary-add',
    description: '查看或编辑模板时，可用自己的模型试查。',
    builtin: builtinDictionaryPrompts,
    select: Settings.selectDictionaryPrompt,
    save: Settings.saveDictionaryPrompt,
    remove: Settings.removeDictionaryPrompt,
  },
  sentence: {
    title: '长难句分析模板',
    noun: '长难句模板',
    addId: 'sentence-add',
    description: '在译文卡片点击「分析原句」。编辑模板时可以试用草稿。',
    builtin: builtinSentencePrompts,
    select: Settings.selectSentencePrompt,
    save: Settings.saveSentencePrompt,
    remove: Settings.removeSentencePrompt,
  },
};
type PromptKind = keyof typeof sections;

type Editor = {
  kind: PromptKind;
  prompt?: TranslationPrompt;
  builtin?: boolean;
};

const promptModes = [
  { value: 'translation', label: '翻译', testID: 'prompts-mode-translation' },
  { value: 'dictionary', label: '词典', testID: 'prompts-mode-dictionary' },
  {
    value: 'sentence',
    label: '长难句分析',
    testID: 'prompts-mode-sentence',
  },
] as const;

const toastId = 'prompt-toast';

export function PromptsPage() {
  const { ready, error, run } =
    useSettingsPage('无法访问提示词配置，请稍后重试。');
  const mode = signal<PromptKind>('translation');
  const isDictionary = () => mode() === 'dictionary';
  const isSentence = () => mode() === 'sentence';
  const dictionary = () =>
    Settings.current()?.dictionary ?? defaultDictionarySettings;
  const sentencePrompts = () =>
    Settings.current()?.sentencePrompts ?? defaultSentencePrompts;
  const settings = () => {
    if (isDictionary()) return dictionary();
    if (isSentence()) return sentencePrompts();
    return Settings.current()?.translationPrompts ?? defaultTranslationPrompts;
  };
  const section = () => sections[mode()];
  const select = (id: string) => commit(() => section().select(id));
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

  const editing = () => sections[editor()?.kind ?? mode()];

  return (
    <View testID="settings-prompts-page" class="gap-5">
      <View class="flex-row justify-center">
        <Tabs value={mode()} style={{ flexShrink: 0 }}>
          <TabsList accessibilityLabel="提示词类型">
            <Each of={promptModes} key={(item) => item.value}>
              {(item) => (
                <TabsTrigger
                  testID={item().testID}
                  accessibilityLabel={item().label}
                  value={item().value}
                  onPress={() => {
                    if (!busy()) mode.set(item().value);
                  }}
                >
                  {item().label}
                </TabsTrigger>
              )}
            </Each>
          </TabsList>
        </Tabs>
      </View>
      <If when={error() && !editor()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
      <If when={ready()}>
        <View class="flex-row flex-wrap items-center justify-between gap-3">
          <View class="min-w-0 flex-1 gap-1">
            <Text
              role="header"
              accessibilityLevel={2}
              class="text-base font-semibold text-foreground"
            >
              {section().title}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {section().description}
            </Text>
          </View>
          <View class="flex-row flex-wrap gap-2">
            <If when={mode() === 'translation'}>
              <Button
                testID="prompt-import"
                icon={Upload}
                variant="ghost"
                disabled={busy()}
                onPress={() => void commit(importPrompts)}
              >
                导入 JSON
              </Button>
              <Button
                testID="prompt-export"
                icon={Download}
                variant="ghost"
                disabled={busy()}
                onPress={() => void commit(exportPrompts)}
              >
                导出 JSON
              </Button>
            </If>
            <Button
              testID={section().addId}
              icon={Plus}
              disabled={busy()}
              onPress={() => showEditor({ kind: mode() })}
            >
              {isDictionary() || isSentence() ? '新建模板' : '新建提示词'}
            </Button>
          </View>
        </View>
        <View class="flex-row flex-wrap items-start gap-5">
          <View class="min-w-0 shrink grow gap-5" style={{ flexBasis: 320 }}>
            <View
              role="group"
              accessibilityLabel={'内置' + section().noun}
              class="gap-2"
            >
              <Text class="text-sm font-semibold text-foreground">内置</Text>
              <View class="overflow-hidden rounded-lg border border-line">
                <Each of={section().builtin} key={(item) => item.id}>
                  {(item, index) => (
                    <PromptRow
                      divided={index() > 0}
                      prompt={item()}
                      active={settings().activeId === item().id}
                      busy={busy()}
                      description={item().description}
                      builtin
                      onOpen={() =>
                        showEditor({
                          kind: mode(),
                          prompt: item(),
                          builtin: true,
                        })
                      }
                      onSelect={() => void select(item().id)}
                    />
                  )}
                </Each>
              </View>
            </View>
            <View
              role="group"
              accessibilityLabel={'自定义' + section().noun}
              class="gap-2"
            >
              <Text class="text-sm font-semibold text-foreground">
                {'我的' + section().noun}
              </Text>
              <If when={!settings().custom.length}>
                <Text class="text-xs leading-5 text-muted-foreground">
                  {'新建' + section().noun + '，或复制内置模板后修改。'}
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
                        onOpen={() =>
                          showEditor({ kind: mode(), prompt: item() })
                        }
                        onSelect={() => void select(item().id)}
                      />
                    )}
                  </Each>
                </View>
              </If>
            </View>
            <If when={isDictionary()}>
              <Card>
                <CardContent>
                  <View class="flex-row items-center justify-between gap-3">
                    <View class="min-w-0 flex-1 gap-0.5">
                      <Text class="text-sm text-foreground">单词自动查词</Text>
                      <Text class="text-xs text-muted-foreground">
                        模型判断单行原文是否需要查词，多行文本和列表直接翻译。
                      </Text>
                    </View>
                    <Switch
                      testID="dictionary-automatic"
                      size="sm"
                      accessibilityLabel="单词自动查词"
                      checked={dictionary().automatic}
                      disabled={busy()}
                      onCheckedChange={(checked) =>
                        void commit(() =>
                          Settings.setDictionaryAutomatic(checked),
                        )
                      }
                    />
                  </View>
                </CardContent>
              </Card>
            </If>
          </View>
          <If when={isDictionary()}>
            <View class="min-w-0 shrink grow gap-2" style={{ flexBasis: 300 }}>
              <DictionarySample promptId={dictionary().activeId} />
              <If
                when={dictionary().custom.some(
                  (item) => item.id === dictionary().activeId,
                )}
              >
                <Text class="text-xs leading-5 text-muted-foreground">
                  示例仅展示排版。编辑当前模板并试查，即可查看模型返回的词条。
                </Text>
              </If>
            </View>
          </If>
          <If when={isSentence()}>
            <View class="min-w-0 shrink grow gap-2" style={{ flexBasis: 300 }}>
              <SentenceSample />
            </View>
          </If>
        </View>
      </If>
      <If when={editor()}>
        <PromptEditor
          prompt={editor()?.prompt}
          builtin={editor()?.builtin}
          kind={editor()?.kind ?? mode()}
          busy={busy()}
          error={error()}
          clearError={() => error.set('')}
          onClose={() => showEditor(null)}
          onSave={(draft, id) =>
            void commit(() => editing().save(draft, id), true)
          }
          onDelete={(id) => void commit(() => editing().remove(id), true)}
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
