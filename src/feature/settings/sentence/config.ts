import {
  decodePromptList,
  originalMessage,
  type TranslationPrompt,
  type TranslationPromptSettings,
} from '../prompts/config';

export const sentencePromptId = 'sentence-analysis';

export const builtinSentencePrompts = [
  {
    id: sentencePromptId,
    name: '长难句分析',
    description: '拆解句子结构，标注成分、从句与难点。',
    systemPrompt:
      '分析原文的句子结构和逻辑关系，标注句子成分、从句、修饰成分以及省略、被动等结构。只做语法标注。说明使用 {{targetLanguage}}。',
    prompt: originalMessage,
  },
] satisfies (TranslationPrompt & { description: string })[];

export const defaultSentencePrompts: TranslationPromptSettings = {
  activeId: sentencePromptId,
  custom: [],
};

export function findSentencePrompt(
  settings: TranslationPromptSettings,
): TranslationPrompt {
  return (
    builtinSentencePrompts.find((item) => item.id === settings.activeId) ??
    settings.custom.find((item) => item.id === settings.activeId) ??
    builtinSentencePrompts[0]
  );
}

export function decodeSentencePrompts(
  value: unknown,
): TranslationPromptSettings {
  return decodePromptList(value, builtinSentencePrompts, sentencePromptId);
}
