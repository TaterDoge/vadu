import { bingSpeechChunks } from '../../../api/speech/bing';
import {
  baiduSpeechUrls,
  googleSpeechUrls,
  youdaoSpeechUrls,
} from '../../../api/speech/urls';
import type { SpeechProvider } from '../../../feature/settings';
import type { LanguageCode } from '../../../languages';
import { playAudioSource } from './audio-playback';

type OnlineSpeechProvider = Exclude<SpeechProvider, 'system'>;

const onlineSources = {
  google: googleSpeechUrls,
  youdao: youdaoSpeechUrls,
  bing: bingSpeechChunks,
  baidu: baiduSpeechUrls,
} satisfies Record<
  OnlineSpeechProvider,
  (
    text: string,
    language: LanguageCode,
    signal: AbortSignal,
  ) => AsyncIterable<string | Uint8Array> | Iterable<string | Uint8Array>
>;

export async function playOnlineSpeech(
  provider: OnlineSpeechProvider,
  text: string,
  language: LanguageCode,
  signal: AbortSignal,
) {
  for await (const source of onlineSources[provider](text, language, signal)) {
    await playAudioSource(source, signal);
  }
}

export type { OnlineSpeechProvider };
