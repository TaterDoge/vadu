import { randomUUID } from 'crypto';

import { updateSettings } from '../store';
import { invalidConfig } from '../validation';
import {
  customPromptLimit,
  decodePromptDraft,
  type PromptDraft,
  type TranslationPromptSettings,
} from './config';

type PromptCollection = {
  section: 'translationPrompts' | 'dictionary' | 'sentencePrompts';
  noun: string;
  builtin: readonly { id: string }[];
  defaultId: string;
};

// 只捕获模板定义。列表必须在配置队列内读取，以免并发保存覆盖其他修改。
export function promptCommands({
  section,
  noun,
  builtin,
  defaultId,
}: PromptCollection) {
  function change(edit: (list: TranslationPromptSettings) => void) {
    return updateSettings(section, (settings) => edit(settings[section]));
  }

  function customIndex(list: TranslationPromptSettings, id: string) {
    const index = list.custom.findIndex((item) => item.id === id);
    if (index < 0) throw invalidConfig(`该自定义${noun}已不存在。`);
    return index;
  }

  function append(drafts: PromptDraft[]) {
    return change(({ custom }) => {
      if (custom.length + drafts.length > customPromptLimit) {
        throw invalidConfig(
          `最多可保存 ${customPromptLimit} 条自定义${noun}。`,
        );
      }
      custom.push(...drafts.map((draft) => ({ id: randomUUID(), ...draft })));
    });
  }

  function save(draft: PromptDraft, id: string | null = null) {
    const prompt = decodePromptDraft(draft);
    if (id === null) return append([prompt]);
    return change((list) => {
      list.custom[customIndex(list, id)] = { id, ...prompt };
    });
  }

  function select(id: string) {
    return change((list) => {
      if (
        !builtin.some((item) => item.id === id) &&
        !list.custom.some((item) => item.id === id)
      ) {
        throw invalidConfig(`该${noun}已不存在。`);
      }
      list.activeId = id;
    });
  }

  function remove(id: string) {
    return change((list) => {
      list.custom.splice(customIndex(list, id), 1);
      if (list.activeId === id) list.activeId = defaultId;
    });
  }

  return { save, select, remove, append };
}
