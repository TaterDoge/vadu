import { invalidConfig } from '../validation';
import { promptCommands } from './collection';
import {
  builtinPrompts,
  customPromptLimit,
  decodePromptDraft,
  promptJsonLimit,
  standardPromptId,
} from './config';

const commands = promptCommands({
  section: 'translationPrompts',
  noun: '提示词',
  builtin: builtinPrompts,
  defaultId: standardPromptId,
});

export const saveTranslationPrompt = commands.save;
export const selectTranslationPrompt = commands.select;
export const removeTranslationPrompt = commands.remove;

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
  return commands.append(drafts);
}
