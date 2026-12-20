import { promptCommands } from '../prompts/collection';
import { updateSettings } from '../store';
import { builtinDictionaryPrompts, dailyDictionaryPromptId } from './config';

const commands = promptCommands({
  section: 'dictionary',
  noun: '词典模板',
  builtin: builtinDictionaryPrompts,
  defaultId: dailyDictionaryPromptId,
});

export const saveDictionaryPrompt = commands.save;
export const selectDictionaryPrompt = commands.select;
export const removeDictionaryPrompt = commands.remove;

export function setDictionaryAutomatic(automatic: boolean) {
  return updateSettings('dictionary', ({ dictionary }) => {
    dictionary.automatic = automatic;
  });
}
