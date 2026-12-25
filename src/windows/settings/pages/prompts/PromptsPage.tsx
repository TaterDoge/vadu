import { Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonGlyph } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Item,
  ItemDescription,
  ItemSeparator,
  ItemTitle,
} from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { colors } from '@/lib/ui/theme';

import { KubaiIcon } from '../../../../components/KubaiIcon';
import type { TranslationPrompt } from '../../../../feature/settings/prompts/config';
import { DictionarySample } from './DictionarySample';
import { PromptEditor } from './PromptEditor';
import { SentenceSample } from './SentenceSample';
import { promptModes, usePromptsPage } from './use-prompts-page';

export function PromptsPage() {
  const page = usePromptsPage();
  const addIcon = KubaiIcon.interaction();
  const addLabel = () =>
    page.isDictionary() || page.isSentence() ? '新建模板' : '新建提示词';
  return (
    <View testID="settings-prompts-page" class="gap-5">
      <View class="flex-row justify-center">
        <Tabs value={page.mode()} style={{ flexShrink: 0 }}>
          <TabsList accessibilityLabel="提示词类型">
            <Each of={promptModes} key={(item) => item.value}>
              {(item) => (
                <TabsTrigger
                  testID={item().testID}
                  accessibilityLabel={item().label}
                  value={item().value}
                  onPress={() => page.changeMode(item().value)}
                >
                  {item().label}
                </TabsTrigger>
              )}
            </Each>
          </TabsList>
        </Tabs>
      </View>
      <If when={page.error() && !page.editor()}>
        <Alert variant="destructive">
          <AlertDescription>{page.error()}</AlertDescription>
        </Alert>
      </If>
      <If when={page.ready()}>
        <View class="flex-row flex-wrap items-center justify-between gap-3">
          <View class="min-w-0 flex-1 gap-1">
            <Text
              role="header"
              accessibilityLevel={2}
              class="text-base font-semibold text-foreground"
            >
              {page.section().title}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {page.section().description}
            </Text>
          </View>
          <View class="flex-row flex-wrap gap-2">
            <Button
              testID={page.section().addId}
              {...addIcon.events}
              accessibilityLabel={addLabel()}
              disabled={page.busy()}
              onPress={() => page.showEditor({ kind: page.mode() })}
            >
              <KubaiIcon
                name="plus"
                size={buttonGlyph().size}
                primary={buttonGlyph().tint}
                background={colors.primary}
                interaction={addIcon}
                disabled={page.busy()}
              />
              {addLabel()}
            </Button>
          </View>
        </View>
        <View class="flex-row flex-wrap items-start gap-5">
          <View class="min-w-0 shrink grow gap-5" style={{ flexBasis: 320 }}>
            <View
              role="group"
              accessibilityLabel={'内置' + page.section().noun}
              class="gap-2"
            >
              <Text class="text-sm font-semibold text-foreground">内置</Text>
              <View class="overflow-hidden rounded-lg border border-line">
                <Each of={page.section().builtin} key={(item) => item.id}>
                  {(item, index) => (
                    <PromptRow
                      divided={index() > 0}
                      prompt={item()}
                      active={page.settings().activeId === item().id}
                      busy={page.busy()}
                      description={item().description}
                      builtin
                      onOpen={() =>
                        page.showEditor({
                          kind: page.mode(),
                          prompt: item(),
                          builtin: true,
                        })
                      }
                      onSelect={() => void page.select(item().id)}
                    />
                  )}
                </Each>
              </View>
            </View>
            <View
              role="group"
              accessibilityLabel={'自定义' + page.section().noun}
              class="gap-2"
            >
              <Text class="text-sm font-semibold text-foreground">
                {'我的' + page.section().noun}
              </Text>
              <If when={!page.settings().custom.length}>
                <Text class="text-xs leading-5 text-muted-foreground">
                  {'新建' + page.section().noun + '，或复制内置模板后修改。'}
                </Text>
              </If>
              <If when={page.settings().custom.length > 0}>
                <View class="overflow-hidden rounded-lg border border-line">
                  <Each of={page.settings().custom} key={(item) => item.id}>
                    {(item, index) => (
                      <PromptRow
                        divided={index() > 0}
                        prompt={item()}
                        active={page.settings().activeId === item().id}
                        busy={page.busy()}
                        description={item().systemPrompt || item().prompt}
                        onOpen={() =>
                          page.showEditor({ kind: page.mode(), prompt: item() })
                        }
                        onSelect={() => void page.select(item().id)}
                      />
                    )}
                  </Each>
                </View>
              </If>
            </View>
            <If when={page.isDictionary()}>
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
                      checked={page.dictionary().automatic}
                      disabled={page.busy()}
                      onCheckedChange={(checked) =>
                        void page.setAutomatic(checked)
                      }
                    />
                  </View>
                </CardContent>
              </Card>
            </If>
          </View>
          <If when={page.isDictionary()}>
            <View class="min-w-0 shrink grow gap-2" style={{ flexBasis: 300 }}>
              <DictionarySample promptId={page.dictionary().activeId} />
              <If
                when={page
                  .dictionary()
                  .custom.some(
                    (item) => item.id === page.dictionary().activeId,
                  )}
              >
                <Text class="text-xs leading-5 text-muted-foreground">
                  示例仅展示排版。编辑当前模板并试查，即可查看模型返回的词条。
                </Text>
              </If>
            </View>
          </If>
          <If when={page.isSentence()}>
            <View class="min-w-0 shrink grow gap-2" style={{ flexBasis: 300 }}>
              <SentenceSample />
            </View>
          </If>
        </View>
      </If>
      <If when={page.editor()}>
        <PromptEditor
          prompt={page.editor()?.prompt}
          builtin={page.editor()?.builtin}
          kind={page.editor()?.kind ?? page.mode()}
          busy={page.busy()}
          error={page.error()}
          clearError={page.clearError}
          onClose={() => page.showEditor(null)}
          onSave={(draft, id) => void page.save(draft, id)}
          onDelete={(id) => void page.remove(id)}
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
  const viewIcon = KubaiIcon.interaction();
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
            {...viewIcon.events}
            disabled={props.busy}
            accessibilityLabel={
              (props.builtin ? '查看' : '编辑') + props.prompt.name
            }
            onPress={props.onOpen}
          >
            <If when={props.builtin}>
              <KubaiIcon
                name="eye"
                size={buttonGlyph('outline', { size: 'sm' }).size}
                interaction={viewIcon}
                disabled={props.busy}
              />
            </If>
            {props.builtin ? '查看' : '编辑'}
          </Button>
        </View>
      </Item>
    </>
  );
}
