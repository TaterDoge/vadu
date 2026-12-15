import { computed, effect, signal, untracked } from 'nsh';

import {
  getLanguage,
  type LanguageCode,
} from '../../../feature/language/catalog';
import {
  Settings,
  type SpeechProvider,
  systemSpeechSupported,
} from '../../../feature/settings';
import {
  type OnlineSpeechProvider,
  playOnlineSpeech,
} from '../../../feature/speech/online-speech';
import { startSystemSpeech } from '../../../feature/speech/system-speech';

type SpeechId = string | symbol;
type Playback = { id: SpeechId; cancel?: () => void };

export type SpeechControls = {
  playing: boolean;
  failed: boolean;
  toggle: () => void;
};

export function useTranslationSpeech() {
  const provider = computed(() => Settings.current()?.speechProvider);
  const playing = signal<Playback | null>(null);
  const failed = signal<SpeechId | null>(null);

  function stop(id?: SpeechId) {
    const current = playing();
    if (current && (id === undefined || id === current.id)) {
      playing.set(null);
      current.cancel?.();
    }
    if (id === undefined || id === failed()) failed.set(null);
  }

  function finish(current: Playback, error: boolean) {
    if (playing() !== current) return;
    stop(current.id);
    if (error) failed.set(current.id);
  }

  async function playOnline(
    current: Playback,
    selected: OnlineSpeechProvider,
    text: string,
    language: LanguageCode,
  ) {
    const controller = new AbortController();
    current.cancel = () => controller.abort();
    try {
      await playOnlineSpeech(selected, text, language, controller.signal);
      finish(current, false);
    } catch {
      finish(current, true);
    }
  }

  // 注册表只登记已验证的映射，缺映射的服务对这门语言不可用。
  function supports(service: SpeechProvider, language: LanguageCode) {
    const speech = getLanguage(language).speech;
    if (service === 'system') return systemSpeechSupported && !!speech.system;
    return speech[service] !== undefined;
  }

  function available(language?: LanguageCode) {
    const selected = provider();
    if (!selected) return false;
    if (language === undefined) {
      return selected === 'system' && systemSpeechSupported;
    }
    return supports(selected, language);
  }

  function toggle(id: SpeechId, text: string, language?: LanguageCode) {
    const selected = provider();
    if (!selected || !available(language) || !text.trim()) return;
    if (playing()?.id === id) {
      stop(id);
      return;
    }
    stop();
    const current: Playback = { id };
    playing.set(current);
    if (selected !== 'system') {
      if (language) void playOnline(current, selected, text, language);
      return;
    }
    try {
      current.cancel = startSystemSpeech(text, language, (error) => {
        current.cancel = undefined;
        finish(current, error);
      });
    } catch {
      finish(current, true);
    }
  }

  function controls(
    id: SpeechId,
    text: string,
    language?: LanguageCode,
  ): SpeechControls | undefined {
    if (!available(language)) return;
    return {
      playing: playing()?.id === id,
      failed: failed() === id,
      toggle: () => toggle(id, text, language),
    };
  }

  effect(() => {
    provider();
    return () => untracked(stop);
  });
  return { controls, stop };
}

export type TranslationSpeech = ReturnType<typeof useTranslationSpeech>;
