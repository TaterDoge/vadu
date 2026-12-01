import { platform } from 'nsh';

import { invalidConfig } from '../validation';

export const systemSpeechSupported = platform.os === 'macos';
export type SpeechProvider = 'system' | 'google' | 'youdao' | 'bing' | 'baidu';
export const defaultSpeechProvider: SpeechProvider = 'youdao';

export function decodeSpeechProvider(value: unknown): SpeechProvider {
  if (
    value === 'system' ||
    value === 'google' ||
    value === 'youdao' ||
    value === 'bing' ||
    value === 'baidu'
  ) {
    return value;
  }
  throw invalidConfig();
}
