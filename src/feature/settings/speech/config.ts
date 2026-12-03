import { platform } from 'nsh';

import { decodeOption } from '../validation';

export const systemSpeechSupported = platform.os === 'macos';
export const speechProviders = [
  'system',
  'google',
  'youdao',
  'bing',
  'baidu',
] as const;
export type SpeechProvider = (typeof speechProviders)[number];
export const defaultSpeechProvider: SpeechProvider = 'youdao';

export function decodeSpeechProvider(value: unknown): SpeechProvider {
  return decodeOption(
    value,
    speechProviders.map((value) => ({ value })),
  );
}
