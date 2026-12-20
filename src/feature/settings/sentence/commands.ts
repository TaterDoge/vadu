import { promptCommands } from '../prompts/collection';
import { builtinSentencePrompts, sentencePromptId } from './config';

const commands = promptCommands({
  section: 'sentencePrompts',
  noun: '长难句模板',
  builtin: builtinSentencePrompts,
  defaultId: sentencePromptId,
});

export const saveSentencePrompt = commands.save;
export const selectSentencePrompt = commands.select;
export const removeSentencePrompt = commands.remove;
