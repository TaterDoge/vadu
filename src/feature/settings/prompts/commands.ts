import { promptCommands } from './collection';
import { builtinPrompts, standardPromptId } from './config';

const commands = promptCommands({
  section: 'translationPrompts',
  noun: '提示词',
  builtin: builtinPrompts,
  defaultId: standardPromptId,
});

export const saveTranslationPrompt = commands.save;
export const selectTranslationPrompt = commands.select;
export const removeTranslationPrompt = commands.remove;
