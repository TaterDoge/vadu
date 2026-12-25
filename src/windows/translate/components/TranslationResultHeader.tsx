import { Text, View } from 'nsh';

import { Select, SelectContent, SelectTrigger } from '@/components/ui/select';
import { colors } from '@/lib/ui/theme';

import type { TranslationSession } from '../../../app/translation-session';
import { KubaiIcon } from '../../../components/KubaiIcon';
import { useTranslationWorkspace } from '../translation-workspace';

export function TranslationResultHeader(props: {
  session: TranslationSession;
}) {
  const { pending, selectModel } = useTranslationWorkspace().translation;
  const { session } = props;
  const { profile } = session;

  return (
    <View class="min-w-0 flex-row items-center gap-2" style={{ paddingEnd: 8 }}>
      <View class="min-w-0 flex-1 flex-row items-center gap-2">
        <View class="h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary">
          <KubaiIcon
            name={session.dictionary() ? 'book-text' : 'server'}
            background={colors.primary}
            size={14}
            primary={colors.primaryForeground}
          />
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
          when={profile().model.length > 1}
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
                flexShrink: 1,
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
        <View class="shrink-0">
          <KubaiIcon.Button
            size="sm"
            iconSize={22}
            accessibilityLabel={session.dictionary() ? '停止查词' : '停止翻译'}
            name="stop"
            onPress={() => session.cancel()}
          />
        </View>
      </If>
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
