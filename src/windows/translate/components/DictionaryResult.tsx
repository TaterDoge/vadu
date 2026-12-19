import { Square, Volume2 } from 'lucide';
import { cleanup, effect, Text, untracked } from 'nsh';

import { IconButton } from '@/components/ui/button';

import { DictionaryEntryView } from '../../../components/DictionaryEntryView';
import type { TranslationSession } from '../translation-session';
import { useTranslationWorkspace } from '../translation-workspace';

function Pronunciation(props: {
  session: TranslationSession;
  label: string;
  text: string;
}) {
  const { speech } = useTranslationWorkspace();
  const id = Symbol(props.label);
  const controls = () =>
    speech.controls(id, props.text, props.session.sourceLanguage());
  effect(() => {
    props.session.input();
    props.session.open();
    cleanup(() => untracked(() => speech.stop(id)));
  });
  return (
    <>
      <IconButton
        size="sm"
        variant="ghost"
        icon={controls()?.playing ? Square : Volume2}
        disabled={!controls() || !props.text}
        accessibilityLabel={
          (controls()?.playing ? '停止朗读' : '朗读') + props.label
        }
        onPress={() => controls()?.toggle()}
      />
      <If when={controls()?.failed}>
        <Text role="alert" class="text-xs text-destructive">
          朗读失败
        </Text>
      </If>
    </>
  );
}

export function DictionaryResult(props: { session: TranslationSession }) {
  const { session } = props;
  const entry = session.entry;
  const word = () => session.input()?.text.trim() ?? '';
  return (
    <DictionaryEntryView
      profileId={session.profile().id}
      entry={entry()}
      word={word()}
      pending={session.pending()}
      termAudio={
        <Pronunciation
          session={session}
          label="词条"
          text={entry().term || word()}
        />
      }
      exampleAudio={
        <Pronunciation
          session={session}
          label="例句"
          text={entry().example ?? ''}
        />
      }
    />
  );
}
