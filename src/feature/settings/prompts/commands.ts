import { randomUUID } from 'crypto';

import { updateSettings } from '../store';
import { invalidConfig } from '../validation';
import {
  customPromptLimit,
  decodePromptDraft,
  findPrompt,
  type PromptDraft,
  promptJsonLimit,
  standardPromptId,
  type TranslationPromptSettings,
} from './config';

function appendPrompts(
  settings: TranslationPromptSettings,
  drafts: PromptDraft[],
) {
  if (settings.custom.length + drafts.length > customPromptLimit) {
    throw invalidConfig(`最多可保存 ${customPromptLimit} 条自定义提示词。`);
  }
  settings.custom.push(
    ...drafts.map((draft) => ({ id: randomUUID(), ...draft })),
  );
}

export function saveTranslationPrompt(
  draft: PromptDraft,
  id: string | null = null,
) {
  const prompt = decodePromptDraft(draft);
  return updateSettings('translationPrompts', ({ translationPrompts }) => {
    if (id === null) {
      appendPrompts(translationPrompts, [prompt]);
      return;
    }
    const index = translationPrompts.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig('该自定义提示词已不存在。');
    translationPrompts.custom[index] = { id, ...prompt };
  });
}

export function selectTranslationPrompt(id: string) {
  return updateSettings('translationPrompts', ({ translationPrompts }) => {
    if (!findPrompt(translationPrompts, id)) {
      throw invalidConfig('该提示词已不存在。');
    }
    translationPrompts.activeId = id;
  });
}

export function removeTranslationPrompt(id: string) {
  return updateSettings('translationPrompts', ({ translationPrompts }) => {
    const index = translationPrompts.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig('该自定义提示词已不存在。');
    translationPrompts.custom.splice(index, 1);
    if (translationPrompts.activeId === id)
      translationPrompts.activeId = standardPromptId;
  });
}

export function importTranslationPrompts(json: string) {
  if (json.length > promptJsonLimit) throw invalidConfig('提示词 JSON 太长。');
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw invalidConfig('请输入有效的提示词 JSON。');
  }
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > customPromptLimit
  ) {
    throw invalidConfig(`JSON 必须包含 1 到 ${customPromptLimit} 条提示词。`);
  }
  const drafts = value.map(decodePromptDraft);
  return updateSettings('translationPrompts', ({ translationPrompts }) =>
    appendPrompts(translationPrompts, drafts),
  );
}
