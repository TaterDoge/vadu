import { randomUUID } from 'crypto';

import {
  customPromptLimit,
  decodePromptDraft,
  type PromptDraft,
} from '../prompts/config';
import { updateSettings } from '../store';
import { invalidConfig } from '../validation';
import { builtinDictionaryPrompts, dailyDictionaryPromptId } from './config';

export function saveDictionaryPrompt(
  draft: PromptDraft,
  id: string | null = null,
) {
  const prompt = decodePromptDraft(draft);
  return updateSettings('dictionary', ({ dictionary }) => {
    if (id === null) {
      if (dictionary.custom.length >= customPromptLimit) {
        throw invalidConfig(
          `最多可保存 ${customPromptLimit} 条自定义词典模板。`,
        );
      }
      dictionary.custom.push({ id: randomUUID(), ...prompt });
      return;
    }
    const index = dictionary.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig('该自定义词典模板已不存在。');
    dictionary.custom[index] = { id, ...prompt };
  });
}

export function selectDictionaryPrompt(id: string) {
  return updateSettings('dictionary', ({ dictionary }) => {
    if (
      !builtinDictionaryPrompts.some((item) => item.id === id) &&
      !dictionary.custom.some((item) => item.id === id)
    ) {
      throw invalidConfig('该词典模板已不存在。');
    }
    dictionary.activeId = id;
  });
}

export function removeDictionaryPrompt(id: string) {
  return updateSettings('dictionary', ({ dictionary }) => {
    const index = dictionary.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig('该自定义词典模板已不存在。');
    dictionary.custom.splice(index, 1);
    if (dictionary.activeId === id)
      dictionary.activeId = dailyDictionaryPromptId;
  });
}

export function setDictionaryAutomatic(automatic: boolean) {
  return updateSettings('dictionary', ({ dictionary }) => {
    dictionary.automatic = automatic;
  });
}
