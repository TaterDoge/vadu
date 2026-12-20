import { batch, computed, effect, signal, untracked } from 'nsh';

import { classify } from '../../../api/classify';
import type { UtilityConnection } from '../../../api/connection';
import { isValidTranslationText } from '../../../api/translation-task';
import {
  createTranslationSession,
  type TranslationInput,
  type TranslationSession,
} from '../../../app/translation-session';
import { Settings } from '../../../feature/settings';
import type { TranslationSpeech } from './use-translation-speech';

function selectedUtility(): UtilityConnection | undefined {
  const settings = Settings.current();
  const selected = settings?.utilityModel;
  if (!selected) return;
  const profile = settings.profiles.find(
    (item) => item.id === selected.profileId,
  );
  if (!profile?.enabled || !profile.model.includes(selected.model)) return;
  return { ...selected, baseUrl: profile.baseUrl, protocol: profile.protocol };
}

export function useTranslationSessions(speech: TranslationSpeech) {
  const classifications = new Map<AbortController, UtilityConnection>();
  // 保存偏好会重新读取配置，卡片和顺序不变时保留列表引用。
  const sessions = signal<TranslationSession[]>([], {
    equals: (previous, next) =>
      previous.length === next.length &&
      previous.every((item, index) => item === next[index]),
  });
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
          if (!profile.enabled || !profile.translationEnabled) continue;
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
        const selected = selectedUtility();
        for (const [controller, utility] of classifications) {
          if (
            selected?.profileId !== utility.profileId ||
            selected.model !== utility.model ||
            selected.baseUrl !== utility.baseUrl ||
            selected.protocol !== utility.protocol
          )
            controller.abort();
        }
      }),
    );
  });

  function cancel() {
    batch(() => {
      for (const session of sessions()) session.cancel();
    });
  }

  function clear() {
    speech.stop();
    for (const session of sessions()) session.clear();
  }

  function readResults() {
    for (const session of sessions()) {
      if (session.dictionary()) session.entry();
      else session.result();
    }
  }

  function submit(input: TranslationInput, targets: TranslationSession[]) {
    const utility = input.action === 'auto' ? selectedUtility() : undefined;
    if (!utility || !targets.length || !isValidTranslationText(input.text)) {
      for (const session of targets) session.submit(input);
      return;
    }
    const controller = new AbortController();
    classifications.set(controller, utility);
    // 参与集合只属于本次提交。停止、替换和移除卡片都会先从集合退出。
    const participants = new Set(targets);
    for (const session of participants) {
      session.waitForClassification(input, () => {
        participants.delete(session);
        if (!participants.size) controller.abort();
      });
    }
    void classify(utility, input.text, controller.signal)
      .catch(() => 'auto' as const)
      .then((action) => {
        classifications.delete(controller);
        if (!participants.size) return;
        const next = {
          ...input,
          action: controller.signal.aborted ? input.action : action,
        };
        batch(() => {
          for (const session of participants) session.submit(next);
        });
      });
  }

  return {
    sessions,
    available,
    pending,
    hasResults,
    readResults,
    submit,
    cancel,
    clear,
  };
}
