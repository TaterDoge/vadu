import { CircleAlert } from 'lucide';
import { effect, Text, untracked, View } from 'nsh';

import { Alert, ALERT_ICON, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { TextView, textViewCaretClass } from '@/components/ui/text-view';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import type { TranslationSpeech } from '../hooks/use-translation-speech';
import type { TranslationSession } from '../translation-session';
import { TranslateTextToolbar } from './TranslateTextToolbar';
import { TranslationResultHeader } from './TranslationResultHeader';

export function TranslateResult(props: {
  session: TranslationSession;
  pending: boolean;
  speech: TranslationSpeech;
}) {
  const { session, speech } = props;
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
            <TranslationResultHeader
              profile={profile}
              session={session}
              pending={props.pending}
              trigger={trigger}
            />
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
                options={{ streaming: session.pending() }}
                streamingCaret={
                  session.pending() ? (
                    <View
                      testID={`translation-result-caret-${id}`}
                      class={textViewCaretClass}
                    />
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
