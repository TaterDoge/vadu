import { cleanup, signal } from 'nsh';

import { toast } from '@/components/ui/toast';

import { Settings } from '../../../../feature/settings';
import {
  builtinDictionaryPrompts,
  defaultDictionarySettings,
} from '../../../../feature/settings/dictionary/config';
import {
  builtinPrompts,
  defaultTranslationPrompts,
  type PromptDraft,
  type TranslationPrompt,
} from '../../../../feature/settings/prompts/config';
import {
  exportPromptJson,
  pickPromptJson,
} from '../../../../feature/settings/prompts/files';
import {
  builtinSentencePrompts,
  defaultSentencePrompts,
} from '../../../../feature/settings/sentence/config';
import { useSettingsPage } from '../../hooks/use-settings-page';
import { holdSettingsFocus } from '../../open';

const sections = {
  translation: {
    title: '翻译提示词',
    noun: '提示词',
    addId: 'prompt-add',
    description: '用于手动、划词和 OCR 翻译。',
    builtin: builtinPrompts,
    select: Settings.selectTranslationPrompt,
    save: Settings.saveTranslationPrompt,
    remove: Settings.removeTranslationPrompt,
  },
  dictionary: {
    title: '词典模板',
    noun: '词典模板',
    addId: 'dictionary-add',
    description: '查看或编辑模板时，可用自己的模型试查。',
    builtin: builtinDictionaryPrompts,
    select: Settings.selectDictionaryPrompt,
    save: Settings.saveDictionaryPrompt,
    remove: Settings.removeDictionaryPrompt,
  },
  sentence: {
    title: '长难句分析模板',
    noun: '长难句模板',
    addId: 'sentence-add',
    description: '在译文卡片点击「分析原句」。编辑模板时可以试用草稿。',
    builtin: builtinSentencePrompts,
    select: Settings.selectSentencePrompt,
    save: Settings.saveSentencePrompt,
    remove: Settings.removeSentencePrompt,
  },
};
type PromptKind = keyof typeof sections;

type Editor = {
  kind: PromptKind;
  prompt?: TranslationPrompt;
  builtin?: boolean;
};

export const promptModes = [
  { value: 'translation', label: '翻译', testID: 'prompts-mode-translation' },
  { value: 'dictionary', label: '词典', testID: 'prompts-mode-dictionary' },
  {
    value: 'sentence',
    label: '长难句分析',
    testID: 'prompts-mode-sentence',
  },
] as const;

const toastId = 'prompt-toast';

export function usePromptsPage() {
  const { ready, error, run } =
    useSettingsPage('无法访问提示词配置，请稍后重试。');
  const mode = signal<PromptKind>('translation');
  const isDictionary = () => mode() === 'dictionary';
  const isSentence = () => mode() === 'sentence';
  const dictionary = () =>
    Settings.current()?.dictionary ?? defaultDictionarySettings;
  const sentencePrompts = () =>
    Settings.current()?.sentencePrompts ?? defaultSentencePrompts;
  const settings = () => {
    if (isDictionary()) return dictionary();
    if (isSentence()) return sentencePrompts();
    return Settings.current()?.translationPrompts ?? defaultTranslationPrompts;
  };
  const section = () => sections[mode()];
  const select = (id: string) => commit(() => section().select(id));
  const editor = signal<Editor | null>(null);
  const busy = signal(false);
  let mounted = true;

  cleanup(() => {
    mounted = false;
    toast.dismiss(toastId);
  });

  function showEditor(next: Editor | null) {
    if (busy()) return;
    error.set('');
    editor.set(next);
  }

  async function commit(action: () => Promise<unknown>, close = false) {
    if (busy()) return;
    busy.set(true);
    error.set('');
    try {
      if ((await run(action)) && close) editor.set(null);
    } finally {
      busy.set(false);
    }
  }

  function showSuccess(message: string) {
    if (mounted) {
      toast.success(message, { id: toastId, testID: toastId, duration: 3000 });
    }
  }

  async function importPrompts() {
    // 系统文件对话框会让主窗失焦，期间不能按失焦隐藏，否则对话框随窗口一起取消。
    const release = holdSettingsFocus();
    try {
      const json = await pickPromptJson();
      if (json === null) return;
      await Settings.importTranslationPrompts(json);
      showSuccess('已导入提示词。');
    } finally {
      release();
    }
  }

  async function exportPrompts() {
    const custom = Settings.current()?.translationPrompts.custom ?? [];
    // 空列表不调用原生导出，避免无反馈地进入忙碌态。
    if (!custom.length) {
      if (mounted) {
        toast.info('暂无可导出的自定义提示词，请先创建。', {
          id: toastId,
          testID: toastId,
          duration: 3000,
        });
      }
      return;
    }
    const name = await exportPromptJson(custom);
    showSuccess('已保存到下载目录：' + name);
  }

  const editing = () => sections[editor()?.kind ?? mode()];

  return {
    ready,
    error,
    mode,
    isDictionary,
    isSentence,
    dictionary,
    settings,
    section,
    select,
    editor,
    busy,
    showEditor,
    changeMode(kind: PromptKind) {
      if (!busy()) mode.set(kind);
    },
    clearError: () => error.set(''),
    importPrompts: () => commit(importPrompts),
    exportPrompts: () => commit(exportPrompts),
    setAutomatic: (checked: boolean) =>
      commit(() => Settings.setDictionaryAutomatic(checked)),
    save: (draft: PromptDraft, id: string | null) =>
      commit(() => editing().save(draft, id), true),
    remove: (id: string) => commit(() => editing().remove(id), true),
  };
}
