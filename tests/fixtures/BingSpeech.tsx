import { host, mount, signal, Text } from 'nsh';

import { bingSpeechChunks } from '../../src/api/speech/bing';
import type { LanguageCode } from '../../src/feature/language/catalog';

function BingSpeechFixture() {
  const status = signal('等待音频');
  async function readAudio() {
    const sizes: number[] = [];
    for await (const chunk of bingSpeechChunks(
      String(host.params.text),
      (host.params.language ?? 'ja') as LanguageCode,
      new AbortController().signal,
    )) {
      sizes.push(chunk.byteLength);
    }
    status.set(sizes.join(','));
  }
  void readAudio().catch(() => status.set('合成失败'));
  return <Text>{status()}</Text>;
}

mount(BingSpeechFixture);
