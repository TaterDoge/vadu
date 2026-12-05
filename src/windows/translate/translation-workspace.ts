import {
  batch,
  cleanup,
  context,
  effect,
  type InputRef,
  signal,
  untracked,
} from 'nsh';
import { currentWindow } from 'nsh/desktop';

import { Settings, settingsErrorMessage } from '../../feature/settings';
import {
  defaultGeneral,
  resolveAutomaticTarget,
} from '../../feature/settings/general/config';
import type { LanguageCode } from '../../languages';
import { useLanguageDetection } from './hooks/use-language-detection';
import { useTranslationScroll } from './hooks/use-translation-scroll';
import { useTranslationSessions } from './hooks/use-translation-sessions';
import { useTranslationSpeech } from './hooks/use-translation-speech';
import type { TranslateWindowStore } from './translate-window-store';

const sourceSpeechId = Symbol('source-speech');
type LanguageSide = 'source' | 'target';

export function createTranslationWorkspace(store: TranslateWindowStore) {
  const window = currentWindow();
  let inputRef: InputRef | undefined;
  const focusInput = () => inputRef?.focus();
  const source = signal('');
  const sourcePreserveLayout = signal(false);
  const target = signal<LanguageCode>(defaultGeneral.defaultTargetLanguage);
  const languagePicker = signal<LanguageSide | null>(null);
  const detection = useLanguageDetection(() => source());
  const speech = useTranslationSpeech();
  const translation = useTranslationSessions(speech);
  const { sessions, available, pending, hasResults } = translation;
  const viewport = useTranslationScroll(
    pending,
    () => {
      for (const session of sessions()) session.result();
    },
    focusInput,
  );
  const settingsLoaded = signal(false);
  const configError = signal('');
  const { submission, ocr, pinned } = store;
  let mounted = true;
  let wasVisible = false;
  let syncedDefaultTarget: LanguageCode | null = null;
  // 上次自动选出的目标只用于显示，不能成为下一次提交的手动选择。
  let selectedTarget: LanguageCode | null = null;

  function setLanguagePicker(side: LanguageSide, open: boolean) {
    if (open) languagePicker.set(side);
    else if (languagePicker() === side) languagePicker.set(null);
  }

  function stopActivity() {
    viewport.stopReturnToTop();
    languagePicker.set(null);
    submission.set(null);
    ocr()?.();
    translation.stop();
  }

  function updateSource(text: string, preserveLayout = false) {
    if (text === source()) {
      sourcePreserveLayout.set(preserveLayout);
      return;
    }
    speech.stop(sourceSpeechId);
    batch(() => {
      source.set(text);
      sourcePreserveLayout.set(preserveLayout);
      detection.schedule(text);
    });
  }

  function clearResults() {
    submission.set(null);
    translation.clear();
  }

  function translate(
    text: string,
    preserveLayout = false,
    targetOverride?: LanguageCode,
  ) {
    const ready = available();
    if (configError() || !ready.length) return;
    languagePicker.set(null);
    speech.stop();
    const selectedSource = detection.sourceLanguage();
    const from =
      selectedSource === 'auto' ? detection.detect(text) : selectedSource;
    const language =
      targetOverride ??
      selectedTarget ??
      resolveAutomaticTarget(
        from,
        Settings.current()?.general ?? defaultGeneral,
      );
    viewport.stopReturnToTop();
    batch(() => {
      target.set(language);
      viewport.atBottom.set(true);
      for (const session of ready)
        session.submit(from ?? 'auto', language, text, preserveLayout);
    });
  }

  void Settings.load()
    .catch((cause) => {
      if (mounted) {
        configError.set(
          settingsErrorMessage(cause, '无法读取翻译服务商配置。'),
        );
      }
    })
    .then(() => {
      if (mounted) settingsLoaded.set(true);
    });

  effect(() => {
    const defaultTarget = Settings.current()?.general.defaultTargetLanguage;
    if (!defaultTarget || defaultTarget === syncedDefaultTarget) return;
    syncedDefaultTarget = defaultTarget;
    selectedTarget = null;
    target.set(defaultTarget);
  });

  // 等浮窗显示且配置加载后再处理请求，隐藏时丢弃未处理的请求。
  effect(() => {
    const visible = window.state()?.visible === true;
    if (!visible && wasVisible) {
      untracked(stopActivity);
    }
    wasVisible = visible;
    if (!visible || !settingsLoaded()) return;

    const request = submission();
    if (request === null) return;
    untracked(() => {
      submission.set(null);
      if (request.target) {
        selectedTarget = null;
        target.set(request.target);
      }
      updateSource(request.text, request.preserveLayout);
      translate(request.text, request.preserveLayout, request.target);
    });
  });

  cleanup(window.on('close', stopActivity));
  cleanup(() => {
    mounted = false;
    stopActivity();
    pinned.set(false);
  });

  cleanup(
    window.on('focusChange', ({ focused }) => {
      if (focused) focusInput();
      else {
        viewport.stopReturnToTop();
        languagePicker.set(null);
        if (!pinned()) window.hide();
      }
    }),
  );

  return {
    viewport,
    settingsLoaded,
    configError,
    sessions,
    pending,
    hasResults,
    source,
    recognizing: () => ocr() !== null,
    sourceSpeech: () =>
      speech.controls(sourceSpeechId, source(), detection.resolved()),
    speech,
    setInputRef: (node: InputRef) => {
      inputRef = node;
    },
    changeSource(text: string) {
      ocr()?.();
      updateSource(text);
    },
    clearResults,
    submit(text: string) {
      if (pending() || !text.trim()) return;
      ocr()?.();
      submission.set({ text, preserveLayout: sourcePreserveLayout() });
    },
    languagePicker,
    setLanguagePicker,
    detection,
    selectSource(value: LanguageCode | 'auto') {
      speech.stop(sourceSpeechId);
      detection.select(value);
    },
    target,
    selectTarget(value: LanguageCode) {
      selectedTarget = value;
      target.set(value);
    },
    pinned,
    togglePin: () => pinned.update((value) => !value),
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
