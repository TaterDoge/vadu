import {
  cleanup,
  effect,
  keymap,
  lifecycle,
  signal,
  untracked,
  type ViewRef,
} from 'nsh';

import { toast } from '@/components/ui/toast';

import {
  captureShortcutKeys,
  Settings,
  settingsErrorMessage,
} from '../../../../feature/settings';
import { shortcutRecording } from '../../../../feature/settings/shortcuts/state';

export function useShortcutSettings() {
  const ready = signal(false);
  const recording = signal<string | null>(null);
  const pending = signal(false);
  const toastId = 'shortcut-toast';
  let persistentToast = false;
  let cancelledByBlur: string | null = null;
  let recordingField: ViewRef | undefined;
  let disposed = false;
  const captureKeys = captureShortcutKeys();

  function showToast(
    text: string,
    type: 'success' | 'error',
    persistent = false,
  ) {
    persistentToast = persistent;
    const options = {
      id: toastId,
      testID: toastId,
      duration: persistent ? Infinity : 3000,
    };
    if (type === 'error') toast.error(text, options);
    else toast.success(text, options);
  }

  function dismissPersistent() {
    if (!persistentToast) return;
    persistentToast = false;
    toast.dismiss(toastId);
  }

  cleanup(() => {
    disposed = true;
    shortcutRecording.set(false);
    toast.dismiss(toastId);
  });

  async function apply(
    action: () => Promise<unknown>,
    reportError: (text: string) => void = (text) =>
      showToast(text, 'error', true),
  ) {
    if (pending() || disposed) return false;
    pending.set(true);
    try {
      await action();
      return !disposed;
    } catch (cause) {
      if (!disposed) {
        reportError(settingsErrorMessage(cause, '无法访问配置，请稍后重试。'));
      }
      return false;
    } finally {
      if (!disposed) pending.set(false);
    }
  }

  void apply(Settings.load).then((loaded) => {
    if (loaded && !disposed) ready.set(true);
  });

  function bindingFor(id: string) {
    return Settings.current()?.shortcuts.find((item) => item.id === id);
  }

  function clearBlurCancellation() {
    cancelledByBlur = null;
  }

  function cancel(releaseFocus = true) {
    const field = recordingField;
    clearBlurCancellation();
    recording.set(null);
    shortcutRecording.set(false);
    recordingField = undefined;
    // 先结束录入再失焦，避免 blur 取消逻辑吞掉下一次点击。
    if (releaseFocus) field?.blur();
    dismissPersistent();
  }

  function toggleRecording(id: string, field: ViewRef | undefined) {
    if (pending()) {
      clearBlurCancellation();
      return;
    }
    const shouldCancel = recording() === id || cancelledByBlur === id;
    cancel();
    if (shouldCancel) return;
    recordingField = field;
    field?.focus();
    shortcutRecording.set(true);
    recording.set(id);
  }

  function handleRecordingBlur(id: string) {
    if (recording() !== id) return;
    cancel(false);
    // macOS 先失焦再派发点击，避免同次点击重新开始录制。
    cancelledByBlur = id;
  }

  async function save(id: string, keystroke: string) {
    if (await apply(() => Settings.setShortcut(id, keystroke))) {
      if (recording() === id) cancel();
    }
  }

  async function resetShortcut(id: string) {
    dismissPersistent();
    if (
      await apply(
        () => Settings.resetShortcut(id),
        (text) => showToast(text, 'error'),
      )
    ) {
      cancel();
      showToast('快捷键已恢复默认。', 'success');
    }
  }

  effect(() => {
    const id = recording();
    if (!id) return;

    const stopCapture = keymap.bind(
      Object.fromEntries(
        captureKeys.map((key) => [
          key,
          () => {
            void save(id, key);
          },
        ]),
      ),
      { when: 'always' },
    );
    const stopEscape = keymap.bind('escape', () => cancel(), {
      when: 'always',
    });
    const stopTab = keymap.bind(
      { tab: () => cancel(false), 'shift+tab': () => cancel(false) },
      { when: 'always', passThrough: true },
    );
    return () => {
      stopCapture();
      stopEscape();
      stopTab();
    };
  });

  effect(() => {
    if (lifecycle() !== 'active') {
      clearBlurCancellation();
      if (recording()) untracked(cancel);
    }
  });

  function toggleEnabled(id: string, enabled: boolean) {
    cancel();
    void apply(
      () => Settings.setShortcutEnabled(id, enabled),
      (text) => showToast(text, 'error'),
    );
  }

  return {
    ready,
    recording,
    pending,
    bindingFor,
    toggleRecording,
    handleRecordingBlur,
    clearBlurCancellation,
    resetShortcut,
    toggleEnabled,
  };
}
