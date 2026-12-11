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
import type { TranslationSession } from './translation-session';

const sourceSpeechId = Symbol('source-speech');
export function createTranslationWorkspace(store: TranslateWindowStore) {
  const window = currentWindow();
  let inputRef: InputRef | undefined;
  const focusInput = () => inputRef?.focus();
  const source = signal('');
  const target = signal<LanguageCode>(defaultGeneral.defaultTargetLanguage);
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
  let blurTimer: ReturnType<typeof setTimeout> | undefined;
  let wasVisible = false;
  let syncedDefaultTarget: LanguageCode | null = null;
  // 上次自动选出的目标只用于显示，不能成为下一次提交的手动选择。
  let selectedTarget: LanguageCode | null = null;

  function clearTransientState() {
    viewport.stopReturnToTop();
    submission.set(null);
    ocr()?.();
    speech.stop();
  }

  function closeWorkspace() {
    translation.cancel();
    clearTransientState();
  }

  function updateSource(text: string) {
    if (text === source()) return;
    speech.stop(sourceSpeechId);
    batch(() => {
      source.set(text);
      detection.schedule(text);
    });
  }

  function clearResults() {
    submission.set(null);
    translation.clear();
  }

  function resolveSourceLanguage(text: string) {
    const selected = detection.sourceLanguage();
    return selected === 'auto' ? detection.detect(text) : selected;
  }

  function selectModel(session: TranslationSession, value: string | null) {
    session.selectModel(value, () => {
      const text = source();
      if (!text.trim()) return;
      return {
        source: resolveSourceLanguage(text) ?? 'auto',
        target: target(),
        text,
      };
    });
  }

  function translate(text: string, targetOverride?: LanguageCode) {
    const ready = available();
    if (configError() || !ready.length) return;
    speech.stop();
    const from = resolveSourceLanguage(text);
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
        session.submit({ source: from ?? 'auto', target: language, text });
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

  // 隐藏时只丢弃尚未处理的提交，已启动的翻译继续接收结果。
  effect(() => {
    const visible = window.state()?.visible === true;
    // 只在窗口重新出现时把键盘交给原文输入；聚焦事件里抢焦点会和点击输入框的落点打架。
    if (visible && !wasVisible) untracked(focusInput);
    if (!visible && wasVisible) {
      untracked(clearTransientState);
    }
    wasVisible = visible;
    if (!visible || !settingsLoaded()) return;

    const request = submission();
    if (request === null) return;
    untracked(() => {
      submission.set(null);
      if (request.automaticLanguages) detection.select('auto');
      if (request.automaticLanguages || request.target) {
        selectedTarget = null;
        target.set(
          request.target ??
            syncedDefaultTarget ??
            defaultGeneral.defaultTargetLanguage,
        );
      }
      updateSource(request.text);
      translate(request.text, request.target);
    });
  });

  function cancelBlurHide() {
    if (blurTimer !== undefined) {
      clearTimeout(blurTimer);
      blurTimer = undefined;
    }
  }

  // 弹层在窗口之外的原生 panel 里拿键盘时主窗口会先报失焦，
  // 等焦点交接结束再按最终状态决定去留。
  const blurSettle = 150;

  function hideNow() {
    if (!mounted || pinned()) return;
    viewport.stopReturnToTop();
    window.hide();
  }

  function hideAfterBlur() {
    blurTimer = undefined;
    if (window.state()?.focused) return;
    hideNow();
  }

  cleanup(window.on('close', closeWorkspace));
  cleanup(() => {
    mounted = false;
    cancelBlurHide();
    closeWorkspace();
    pinned.set(false);
  });

  cleanup(
    window.on('focusChange', ({ focused }) => {
      cancelBlurHide();
      if (focused) return;
      blurTimer = setTimeout(hideAfterBlur, blurSettle);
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
    selectModel,
    submit(text: string) {
      if (pending() || !text.trim()) return;
      ocr()?.();
      submission.set({ text });
    },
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
