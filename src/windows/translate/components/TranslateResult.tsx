import { CircleAlert } from 'lucide';
import { effect, Text, untracked, View } from 'nsh';

import { Alert, ALERT_ICON, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { TextView, TextViewCaret } from '@/components/ui/text-view';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import type { TranslationSession } from '../translation-session';
import { useTranslationWorkspace } from '../translation-workspace';
import { TranslateTextToolbar } from './TranslateTextToolbar';
import { TranslationResultHeader } from './TranslationResultHeader';

export function TranslateResult(props: { session: TranslationSession }) {
  // 卡片按 Profile ID 挂载；重排和保存时复用会话及其内部信号。
  const session = props.session;
  const { speech } = useTranslationWorkspace();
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
    if (!session.result()) untracked(() => speech.stop(id));
  });

  return (
    <Card
      testID={`translation-result-${id}`}
      role="region"
      accessibilityLabel={profile().name + '翻译结果'}
      style={{
        backgroundColor: colors.surface,
        paddingVertical: 0,
        gap: 0,
        flexShrink: 0,
      }}
    >
      <Collapsible
        open={open()}
        onOpenChange={({ open: next }) => {
          open.set(next);
          if (!next) speech.stop(id);
        }}
      >
        <CollapsibleTrigger
          first
          chevron="down"
          accessibilityLabel={profile().name + '翻译内容'}
          style={{
            width: 32,
            minHeight: 28,
            flexShrink: 0,
            marginHorizontal: 0,
          }}
        />
        <CollapsibleContent
          panel={{ paddingBottom: 4 }}
          renderHeader={(trigger) => (
            <TranslationResultHeader session={session} trigger={trigger} />
          )}
        >
          <View class="gap-1 p-2">
            <If when={session.error()}>
              <Alert variant="destructive">
                <Icon
                  icon={CircleAlert}
                  size={ALERT_ICON}
                  tint={colors.destructive}
                />
                <AlertDescription>{session.error()}</AlertDescription>
              </Alert>
            </If>
            <If when={session.cancelled()}>
              <Text class="text-xs text-muted-foreground">已取消翻译</Text>
            </If>
            <If
              when={
                session.result() || (!session.error() && !session.cancelled())
              }
            >
              <TextView
                testID={`translation-result-text-${id}`}
                selectable
                class={`text-sm leading-5 ${session.result() ? 'text-foreground' : 'text-muted-foreground'}`}
                markdown={session.result() || summary()}
                options={{
                  streaming: session.pending(),
                  // 译文必须按源行显示，Markdown 默认会把单个换行折成空格。
                  preserveLineBreaks: true,
                }}
                streamingCaret={
                  session.pending() ? (
                    <TextViewCaret testID={`translation-result-caret-${id}`} />
                  ) : undefined
                }
              />
            </If>
          </View>
          <TranslateTextToolbar
            value={session.result()}
            label="译文"
            speech={speech.controls(
              id,
              session.result(),
              session.language() ?? undefined,
            )}
          />
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
