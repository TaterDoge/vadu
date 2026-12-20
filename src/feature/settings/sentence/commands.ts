import { randomUUID } from 'crypto';

import {
  customPromptLimit,
  decodePromptDraft,
  type PromptDraft,
} from '../prompts/config';
import { updateSettings } from '../store';
import { invalidConfig } from '../validation';
import { builtinSentencePrompts, sentencePromptId } from './config';

export function saveSentencePrompt(
  draft: PromptDraft,
  id: string | null = null,
) {
  const prompt = decodePromptDraft(draft);
  return updateSettings('sentencePrompts', ({ sentencePrompts }) => {
    if (id === null) {
      if (sentencePrompts.custom.length >= customPromptLimit) {
        throw invalidConfig(
          `最多可保存 ${customPromptLimit} 条自定义长难句模板。`,
        );
      }
      sentencePrompts.custom.push({ id: randomUUID(), ...prompt });
      return;
    }
    const index = sentencePrompts.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig('该自定义长难句模板已不存在。');
    sentencePrompts.custom[index] = { id, ...prompt };
  });
}

export function selectSentencePrompt(id: string) {
  return updateSettings('sentencePrompts', ({ sentencePrompts }) => {
    if (
      !builtinSentencePrompts.some((item) => item.id === id) &&
      !sentencePrompts.custom.some((item) => item.id === id)
    ) {
      throw invalidConfig('该长难句模板已不存在。');
    }
    sentencePrompts.activeId = id;
  });
}

export function removeSentencePrompt(id: string) {
  return updateSettings('sentencePrompts', ({ sentencePrompts }) => {
    const index = sentencePrompts.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig('该自定义长难句模板已不存在。');
    sentencePrompts.custom.splice(index, 1);
    if (sentencePrompts.activeId === id)
      sentencePrompts.activeId = sentencePromptId;
  });
}
