import { type JSX, Text, View } from 'nsh';
import type { TextViewDocument, TextViewInline } from 'nsh/base';

import { TextView } from '@/components/ui/text-view';
import { tints } from '@/lib/ui/theme';

import type { DictionaryEntry } from '../feature/dictionary/entry';
import { findExampleTerm } from '../feature/dictionary/lookup';
import { KubaiIcon } from './KubaiIcon';

function exampleDocument(
  sentence: string,
  word: string,
  term: string,
  audio: boolean,
): TextViewDocument {
  const content: TextViewInline[] = [];
  const match = findExampleTerm(sentence, word, term);
  if (match) {
    const { start, end } = match;
    content.push(
      { type: 'text', text: sentence.slice(0, start) },
      {
        type: 'strong',
        content: [{ type: 'text', text: sentence.slice(start, end) }],
      },
      { type: 'text', text: sentence.slice(end) },
    );
  } else content.push({ type: 'text', text: sentence });
  if (audio) {
    content.push(
      { type: 'text', text: ' ' },
      { type: 'custom', name: 'example-audio' },
    );
  }
  return { blocks: [{ type: 'paragraph', content }] };
}

function DictionaryExample(props: {
  example: string;
  translation?: string;
  word: string;
  term: string;
  audio?: JSX.Element;
}) {
  return (
    <View class="gap-1 rounded-md bg-foreground/4 p-2 enabled:hover:bg-foreground/8">
      <TextView
        selectable
        class="text-sm leading-5 text-foreground"
        document={exampleDocument(
          props.example,
          props.word,
          props.term,
          Boolean(props.audio),
        )}
        renderCustom={(node) =>
          node.name === 'example-audio' ? (
            <View
              class="h-4 justify-center"
              style={{ verticalAlign: 'middle' }}
            >
              {props.audio}
            </View>
          ) : (
            <Text>{node.text ?? ''}</Text>
          )
        }
      />
      <If when={props.translation}>
        <Text class="text-sm text-muted-foreground">{props.translation}</Text>
      </If>
    </View>
  );
}

function DictionaryNotes(props: {
  testID?: string;
  etymology?: string;
  synonyms?: string;
}) {
  return (
    <View
      testID={props.testID}
      class="gap-1.5 rounded-md p-2"
      style={{ backgroundColor: tints.warning }}
    >
      <If when={props.etymology}>
        <Text class="text-sm leading-5 text-foreground">
          <KubaiIcon name="lightbulb" size={16} verticalAlign="-10%" />
          {'词源：' + props.etymology}
        </Text>
      </If>
      <If when={props.synonyms}>
        <Text class="text-sm leading-5 text-foreground">
          {'近义词：' + props.synonyms}
        </Text>
      </If>
    </View>
  );
}

export function DictionaryEntryView(props: {
  entry: Partial<DictionaryEntry>;
  word: string;
  pending: boolean;
  profileId?: string;
  termAudio?: JSX.Element;
  exampleAudio?: JSX.Element;
}) {
  const entry = () => props.entry;
  const word = () => props.word;
  const term = () => entry().term || word();
  const etymology = () => entry().etymology?.trim();
  const synonyms = () => entry().synonyms?.trim();
  const metadata = () =>
    [entry().phonetic, entry().partOfSpeech].filter(Boolean).join('    ');
  return (
    <View
      testID={props.profileId && 'dictionary-entry-' + props.profileId}
      class="gap-2 px-1"
      focusable={false}
    >
      <View class="flex-row items-center gap-2">
        <View class="min-w-0 flex-1 flex-row flex-wrap items-center gap-1">
          <Text class="min-w-0 shrink text-xl font-semibold text-foreground">
            {term()}
          </Text>
          {props.termAudio}
          <If when={word() !== term()}>
            <Text class="shrink text-xs text-muted-foreground">
              {'词形 ' + word()}
            </Text>
          </If>
        </View>
        <If when={entry().difficulty}>
          <Text class="rounded-full border border-line px-2 py-0.5 text-xs text-muted-foreground">
            {'约 ' + entry().difficulty}
          </Text>
        </If>
      </View>
      <If when={metadata()}>
        <Text class="text-sm text-muted-foreground">{metadata()}</Text>
      </If>
      <If when={entry().translation}>
        <Text class="text-base font-semibold text-foreground">
          {entry().translation}
        </Text>
      </If>
      <If when={entry().definition}>
        <Text class="text-sm leading-5 text-foreground">
          {entry().definition}
        </Text>
      </If>
      <If when={props.pending && !entry().translation}>
        <Text class="text-sm text-muted-foreground">正在查词…</Text>
      </If>
      <If when={entry().example}>
        <DictionaryExample
          example={entry().example ?? ''}
          translation={entry().exampleTranslation}
          word={word()}
          term={term()}
          audio={props.exampleAudio}
        />
      </If>
      <If when={etymology() || synonyms()}>
        <DictionaryNotes
          testID={props.profileId && 'dictionary-notes-' + props.profileId}
          etymology={etymology()}
          synonyms={synonyms()}
        />
      </If>
    </View>
  );
}
