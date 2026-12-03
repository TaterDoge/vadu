import { batch, computed, effect, signal, untracked } from 'nsh';

import { Settings } from '../../../feature/settings';
import {
  createTranslationSession,
  type TranslationSession,
} from '../translation-session';
import type { TranslationSpeech } from './use-translation-speech';

export function useTranslationSessions(speech: TranslationSpeech) {
  const sessions = signal<TranslationSession[]>([]);
  const available = computed(() =>
    sessions().filter((session) => !session.unavailable()),
  );
  const pending = computed(() =>
    sessions().some((session) => session.pending()),
  );
  const hasResults = computed(() =>
    sessions().some(
      (session) =>
        Boolean(session.result()) ||
        Boolean(session.error()) ||
        session.cancelled(),
    ),
  );

  effect(() => {
    const profiles = Settings.current()?.profiles ?? [];
    untracked(() =>
      batch(() => {
        // 用 Profile ID 保留重排前的译文和模型选择，停用时取消卡片请求。
        const previous = new Map(
          sessions().map((session) => [session.profile().id, session]),
        );
        const next: TranslationSession[] = [];
        for (const profile of profiles) {
          if (!profile.enabled) continue;
          const session = previous.get(profile.id);
          if (session) {
            previous.delete(profile.id);
            session.updateProfile(profile);
          }
          next.push(session ?? createTranslationSession(profile));
        }
        for (const [id, session] of previous) {
          session.cancel();
          speech.stop(id);
        }
        sessions.set(next);
      }),
    );
  });

  function cancel() {
    batch(() => {
      for (const session of sessions()) session.cancel();
    });
  }

  function stop() {
    cancel();
    speech.stop();
  }

  function clear() {
    speech.stop();
    for (const session of sessions()) session.clear();
  }

  return { sessions, available, pending, hasResults, cancel, stop, clear };
}
