import {
  batch,
  cleanup,
  Clipboard,
  context,
  effect,
  type InputRef,
  signal,
  untracked,
} from 'nsh';

import { createToaster } from '@/components/ui/toast';

import type {
  TranslationInput,
  TranslationSession,
} from '../../app/translation-session';
import { canAutoLookup, isLatinWord } from '../../feature/dictionary/lookup';
import type { LanguageCode } from '../../feature/language/catalog';
import { Settings, settingsErrorMessage } from '../../feature/settings';
import { defaultDictionarySettings } from '../../feature/settings/dictionary/config';
import { useTranslationLanguages } from './hooks/use-translation-languages';
import { useTranslationScroll } from './hooks/use-translation-scroll';
import { useTranslationSessions } from './hooks/use-translation-sessions';
import { useTranslationSpeech } from './hooks/use-translation-speech';
import { useWindowLifecycle } from './hooks/use-window-lifecycle';
import type {
  TranslateWindowStore,
  TranslationSubmission,
} from './translate-window-store';

const sourceSpeechId = Symbol('source-speech');

function useTranslationSettings() {
  const settingsLoaded = signal(false);
  const configError = signal('');
  let mounted = true;
  cleanup(() => {
    mounted = false;
  });

  void Settings.load()
    .catch((cause) => {
      if (mounted)
        configError.set(
          settingsErrorMessage(cause, '无法读取翻译服务商配置。'),
        );
    })
    .then(() => {
      if (mounted) settingsLoaded.set(true);
    });

  return { settingsLoaded, configError };
}

export function createTranslationWorkspace(store: TranslateWindowStore) {
  const { submission, ocr } = store;
  const { settingsLoaded, configError } = useTranslationSettings();
  const source = signal('');
  let inputRef: InputRef | undefined;
  const focus = () => inputRef?.focus();
  const languages = useTranslationLanguages();
  const speech = useTranslationSpeech();
  const translation = useTranslationSessions(speech);
  let selection:
    { owner: TranslationSession | 'source'; text: string } | undefined;
  function selectText(owner: TranslationSession | 'source', text: string) {
    if (text) selection = { owner, text };
    else if (selection?.owner === owner) selection = undefined;
  }
  const { toast, toaster: CopyToaster } = createToaster({
    side: 'start',
    align: 'center',
    duration: 1500,
  });
  let copyVersion = 0;
  async function copyText(text: string) {
    const version = ++copyVersion;
    try {
      const outcome = await Clipboard.writeText(text);
      // 部分平台只返回 requested，与工具栏的复制反馈保持一致。
      if (outcome !== 'failed' && version === copyVersion) {
        toast.success('复制成功', { id: 'translation-copy' });
      }
      return outcome !== 'failed';
    } catch {
      return false;
    }
  }
  store.copyTranslation = () => {
    const text = selection?.text ?? translation.sessions()[0]?.copyText();
    if (text && (selection || text.trim())) void copyText(text);
  };
  cleanup(() => {
    store.copyTranslation = () => {};
  });
  const viewport = useTranslationScroll(
    translation.pending,
    translation.readResults,
    focus,
  );

  function clearTransientState() {
    selection = undefined;
    copyVersion++;
    toast.dismiss();
    viewport.stopReturnToTop();
    submission.set(null);
    ocr()?.();
    speech.stop();
  }

  const window = useWindowLifecycle(store.pinned, {
    onShow: focus,
    onHide: clearTransientState,
    onClose() {
      translation.cancel();
      clearTransientState();
    },
  });

  function updateSource(text: string) {
    if (text === source()) return;
    selectText('source', '');
    speech.stop(sourceSpeechId);
    batch(() => {
      source.set(text);
      languages.schedule(text);
    });
  }

  function buildInput(text: string, target?: LanguageCode): TranslationInput {
    const { automatic } =
      Settings.current()?.dictionary ?? defaultDictionarySettings;
    const detected = languages.detect(text);
    const lookup = automatic && canAutoLookup(text);
    // 单个拉丁词的识别容易出错，例如 run 会被识别为德语。
    const inferSource = lookup && isLatinWord(text.trim());
    return {
      text,
      target: target ?? languages.resolveTarget(detected),
      action: lookup ? 'auto' : 'translate',
      source: inferSource ? 'auto' : (detected ?? 'auto'),
      speechLanguage: detected ?? undefined,
    };
  }

  function execute(request: TranslationSubmission) {
    batch(() => {
      updateSource(request.text);
      languages.prepare(request);
      if (configError() || !translation.available().length) return;
      speech.stop();
      viewport.prepareSubmission();
      translation.submit(
        buildInput(request.text, request.target),
        translation.available(),
      );
    });
  }

  function submit(text: string) {
    if (translation.pending() || !text.trim()) return;
    ocr()?.();
    if (!settingsLoaded() || !window.visible()) {
      submission.set({ text });
      return;
    }
    execute({ text });
  }

  effect(() => {
    if (!window.visible() || !settingsLoaded()) return;
    const request = submission();
    if (!request) return;
    untracked(() => {
      submission.set(null);
      execute(request);
    });
  });

  function selectModel(session: TranslationSession, value: string | null) {
    session.selectModel(value, () => resubmit(session));
  }

  function resubmit(session: TranslationSession) {
    const text = source();
    if (!text.trim() || session.pending()) return;
    speech.stop();
    batch(() =>
      translation.submit(buildInput(text, languages.target()), [session]),
    );
  }

  return {
    window,
    CopyToaster,
    copyText,
    viewport,
    settingsLoaded,
    configError,
    recognizing: () => ocr() !== null,
    speech,
    input: {
      source: () => source(),
      setRef(node: InputRef | undefined) {
        inputRef = node;
      },
      focus,
      speech: () =>
        speech.controls(
          sourceSpeechId,
          source(),
          languages.detected() ?? undefined,
        ),
      change(text: string) {
        ocr()?.();
        updateSource(text);
      },
      clear() {
        ocr()?.();
        updateSource('');
        submission.set(null);
        translation.clear();
        focus();
      },
    },
    languages: {
      detected: languages.detected,
      target: languages.target,
      selectTarget(value: LanguageCode) {
        languages.selectTarget(value);
        if (
          !source().trim() ||
          translation.pending() ||
          !translation.hasResults()
        )
          return;
        speech.stop();
        translation.submit(
          buildInput(source(), value),
          translation.available(),
        );
      },
    },
    translation: {
      selectText,
      sessions: translation.sessions,
      pending: translation.pending,
      hasResults: translation.hasResults,
      submit,
      resubmit,
      selectModel,
    },
  };
}

export const TranslationWorkspaceContext = context<ReturnType<
  typeof createTranslationWorkspace
> | null>(null);

export function useTranslationWorkspace() {
  const workspace = TranslationWorkspaceContext();
  if (!workspace) throw new Error('翻译工作区未挂载。');
  return workspace;
}
