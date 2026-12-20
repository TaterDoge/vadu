import type { TranslationSession } from '../../../app/translation-session';
import { DictionaryEntryView } from '../../../components/DictionaryEntryView';
import { Pronunciation } from './Pronunciation';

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
