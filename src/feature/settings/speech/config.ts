import { platform } from 'nsh';

import { decodeOption } from '../validation';

export const systemSpeechSupported = platform.os === 'macos';
export const speechProviders = [
  { value: 'youdao', title: '有道' },
  { value: 'google', title: 'google' },
  { value: 'bing', title: 'bing' },
  { value: 'baidu', title: 'baidu' },
  { value: 'system', title: '系统' },
] as const;

export type SpeechProvider = (typeof speechProviders)[number]['value'];
export const defaultSpeechProvider: SpeechProvider = 'youdao';

export function decodeSpeechProvider(value: unknown): SpeechProvider {
  return decodeOption(value, speechProviders);
}
