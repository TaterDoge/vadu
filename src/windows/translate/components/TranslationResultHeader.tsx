import { CirclePause, Server } from 'lucide';
import type { JSX } from 'nsh';
import { Text, View } from 'nsh';

import { IconButton } from '@/components/ui/button';
import { Select, SelectContent, SelectTrigger } from '@/components/ui/select';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import type { TranslationSession } from '../translation-session';
import { useTranslationWorkspace } from '../translation-workspace';

export function TranslationResultHeader(props: {
  session: TranslationSession;
  trigger: JSX.Element;
}) {
  const { pending, selectModel } = useTranslationWorkspace();
  const { session } = props;
  const { profile } = session;
  const canSelectModel = () =>
    profile().model.length > 1 && !session.unavailable();

  return (
    <View class="min-w-0 flex-row items-center gap-2 bg-muted px-2 py-1">
      <View class="min-w-0 flex-1 flex-row items-center gap-2">
        <View class="h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary">
          <Icon icon={Server} size={14} tint={colors.primaryForeground} />
        </View>
        <View class="min-w-0 shrink" style={{ maxWidth: '50%' }}>
          <Text
            class="text-sm font-semibold text-foreground"
            style={{ numberOfLines: 1, textOverflow: 'ellipsis' }}
          >
            {profile().name}
          </Text>
        </View>
        <If
          when={canSelectModel()}
          else={<SelectedModelLabel session={session} />}
        >
          <Select
            value={session.model() ?? null}
            onValueChange={(value) => selectModel(session, value)}
            disabled={pending()}
          >
            <SelectTrigger
              testID={`translation-model-${profile().id}`}
              accessibilityLabel={profile().name + '模型'}
              style={{
                minWidth: 0,
                flex: 1,
                height: 26,
                backgroundColor: colors.background,
              }}
            />
            <SelectContent
              items={profile().model.map((value) => ({
                value,
                title: value,
              }))}
              cover={false}
            />
          </Select>
        </If>
      </View>
      <If when={session.pending()}>
        <IconButton
          size="sm"
          variant="destructive"
          accessibilityLabel="停止翻译"
          icon={CirclePause}
          onPress={() => session.cancel()}
        />
      </If>
      {props.trigger}
    </View>
  );
}

function SelectedModelLabel(props: { session: TranslationSession }) {
  return (
    <If when={props.session.model()}>
      <View class="min-w-0 shrink rounded bg-background px-1.5 py-0.5">
        <Text
          class="text-xs text-muted-foreground"
          style={{ numberOfLines: 1, textOverflow: 'ellipsis' }}
        >
          {props.session.model()}
        </Text>
      </View>
    </If>
  );
}
