import {
  batch,
  cleanup,
  context,
  effect,
  type InputRef,
  signal,
  untracked,
} from 'nsh';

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
  const languages = useTranslationLanguages(source);
  const speech = useTranslationSpeech();
  const translation = useTranslationSessions(speech);
  const viewport = useTranslationScroll(
    translation.pending,
    translation.readResults,
    focus,
  );

  function clearTransientState() {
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
    speech.stop(sourceSpeechId);
    batch(() => {
      source.set(text);
      languages.schedule(text);
    });
  }

  function buildInput(text: string, target: LanguageCode): TranslationInput {
    const { automatic } =
      Settings.current()?.dictionary ?? defaultDictionarySettings;
    const detected = languages.resolveSource();
    const lookup = automatic && canAutoLookup(text);
    // 单个拉丁词的识别容易出错，例如 run 会被识别为德语。
    const inferSource =
      lookup && languages.source() === 'auto' && isLatinWord(text.trim());
    return {
      text,
      target,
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
      const pair = languages.resolve(request.target);
      viewport.prepareSubmission();
      translation.submit(
        buildInput(request.text, pair.target),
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
        speech.controls(sourceSpeechId, source(), languages.detected()),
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
      source: languages.source,
      sourceItems: languages.sourceItems,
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
      selectSource(value: LanguageCode | 'auto') {
        speech.stop(sourceSpeechId);
        languages.selectSource(value);
      },
    },
    translation: {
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
