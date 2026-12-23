import { Lightbulb } from 'lucide';
import { type JSX, Text, View } from 'nsh';
import type { TextViewDocument, TextViewInline } from 'nsh/base';

import { TextView } from '@/components/ui/text-view';
import { Icon } from '@/lib/ui/icons';
import { colors, tints } from '@/lib/ui/theme';

import type { DictionaryEntry } from '../feature/dictionary/entry';
import { findExampleTerm } from '../feature/dictionary/lookup';

function exampleDocument(
  sentence: string,
  word: string,
  term: string,
  exampleAudio?: JSX.Element,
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
  if (exampleAudio) {
    content.push(
      { type: 'text', text: ' ' },
      { type: 'custom', name: 'example-audio' },
    );
  }
  return { blocks: [{ type: 'paragraph', content }] };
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
      class="gap-2 p-1"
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
        <View class="gap-1 rounded-md bg-card p-2">
          <TextView
            selectable
            class="text-sm leading-5 text-foreground"
            document={exampleDocument(
              entry().example ?? '',
              word(),
              term(),
              props.exampleAudio,
            )}
            renderCustom={(node) =>
              node.name === 'example-audio' ? (
                <View
                  class="h-4 justify-center"
                  style={{ verticalAlign: 'middle' }}
                >
                  {props.exampleAudio}
                </View>
              ) : (
                <Text>{node.text ?? ''}</Text>
              )
            }
          />
          <If when={entry().exampleTranslation}>
            <Text class="text-sm text-muted-foreground">
              {entry().exampleTranslation}
            </Text>
          </If>
        </View>
      </If>
      <If when={etymology() || synonyms()}>
        <View
          testID={props.profileId && 'dictionary-notes-' + props.profileId}
          class="flex-row items-start gap-2 rounded-md p-2"
          style={{ backgroundColor: tints.warning }}
        >
          <View class="pt-0.5">
            <Icon icon={Lightbulb} size={16} tint={colors.warning} />
          </View>
          <View class="min-w-0 flex-1 gap-1.5">
            <If when={etymology()}>
              <Text class="text-sm leading-5 text-foreground">
                {'词源：' + etymology()}
              </Text>
            </If>
            <If when={synonyms()}>
              <Text class="text-sm leading-5 text-foreground">
                {'近义词：' + synonyms()}
              </Text>
            </If>
          </View>
        </View>
      </If>
    </View>
  );
}
