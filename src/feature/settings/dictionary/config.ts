import { isRecord } from '../../../lib/utils/record';
import {
  decodePromptList,
  originalMessage,
  type TranslationPrompt,
} from '../prompts/config';
import { invalidConfig } from '../validation';

export type DictionarySettings = {
  automatic: boolean;
  activeId: string;
  custom: TranslationPrompt[];
};

export const dailyDictionaryPromptId = 'dictionary-daily';
export const programmingDictionaryPromptId = 'dictionary-programming';

export const builtinDictionaryPrompts = [
  {
    id: dailyDictionaryPromptId,
    name: '日常英语',
    description: '优先解释日常用法。',
    systemPrompt:
      '优先解释词条在日常生活里最常用的含义；非英语词条也按同样方式解释。释义和例句译文使用 {{targetLanguage}}。',
    prompt: originalMessage,
  },
  {
    id: programmingDictionaryPromptId,
    name: '编程英语',
    description: '优先软件开发中的技术义。',
    systemPrompt:
      '词条有软件开发中的常见用法时，优先解释该技术义，并给出开发场景的例句。释义和例句译文使用 {{targetLanguage}}。',
    prompt: originalMessage,
  },
] satisfies (TranslationPrompt & { description: string })[];

export const defaultDictionarySettings: DictionarySettings = {
  automatic: true,
  activeId: dailyDictionaryPromptId,
  custom: [],
};

export function findDictionaryPrompt(
  settings: DictionarySettings,
): TranslationPrompt {
  return (
    builtinDictionaryPrompts.find((item) => item.id === settings.activeId) ??
    settings.custom.find((item) => item.id === settings.activeId) ??
    builtinDictionaryPrompts[0]
  );
}

export function decodeDictionarySettings(value: unknown): DictionarySettings {
  if (!isRecord(value)) throw invalidConfig();
  return {
    ...decodePromptList(
      value,
      builtinDictionaryPrompts,
      dailyDictionaryPromptId,
    ),
    automatic:
      typeof value.automatic === 'boolean'
        ? value.automatic
        : defaultDictionarySettings.automatic,
  };
}
