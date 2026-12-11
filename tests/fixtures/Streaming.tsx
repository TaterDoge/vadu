import { mount, View } from 'nsh';

import { TextView, TextViewCaret } from '@/components/ui/text-view';

import { StreamingTextView } from '../../src/windows/translate/components/StreamingTextView';

function Streaming() {
  return (
    <View class="w-[400px] gap-2 p-4">
      <TextView
        testID="base"
        markdown="hey hello world"
        streamingCaret={<TextViewCaret testID="base-caret" />}
      />
      <StreamingTextView
        testID="stream"
        markdown="hey hello world"
        streaming
        options={{ streaming: true, preserveLineBreaks: true }}
        streamingCaret={<TextViewCaret testID="stream-caret" />}
      />
      <StreamingTextView
        testID="block"
        markdown={'```txt\ncode\n```'}
        streaming
        options={{ streaming: true }}
        streamingCaret={<TextViewCaret testID="block-caret" />}
      />
    </View>
  );
}

mount(Streaming);
