import { cleanup, computed, effect, keymap, platform, signal } from 'nsh';
import { GlobalShortcut, Window } from 'nsh/desktop';

import { openSettings } from '../../../windows/settings/open';
import { openTranslateWindow } from '../../../windows/translate/open';
import {
  toggleTranslatePin,
  translateWindowId,
} from '../../../windows/translate/translate-window-store';
import { cancelOcr, runOcrAction } from '../../ocr/runtime';
import { type AppSettings, currentSettings } from '../store';
import { SettingsError } from '../validation';

const shortcutActions = [
  {
    id: 'toggle-translate',
    scope: 'global',
    run: openTranslateWindow,
  },
  {
    id: 'open-settings',
    scope: translateWindowId,
    run: openSettings,
  },
  {
    id: 'pin-translate',
    scope: translateWindowId,
    run: toggleTranslatePin,
  },
  {
    id: 'hide-translate',
    scope: translateWindowId,
    keystroke: 'cmd+w',
    run: () => Window.get(translateWindowId)?.hide(),
  },
  {
    id: 'ocr-translate',
    scope: 'global',
    run: () => void runOcrAction('ocr-translate'),
  },
  {
    id: 'ocr-copy',
    scope: 'global',
    run: () => void runOcrAction('ocr-copy'),
  },
] as const;

const doubleEscapeIntervalMs = 350;

export const shortcutRecording = signal(false);
/** 每个全局动作独立的注册状态；旧动作的派生状态保持不变。 */
export const shortcutStatus = signal<Record<string, string>>({});
export const translateShortcutStatus = computed(
  () => shortcutStatus()['toggle-translate'] ?? '正在读取快捷键配置…',
);

function setStatus(id: string, text: string) {
  shortcutStatus.update((current) => ({ ...current, [id]: text }));
}

// 同一系统组合的上一轮注册必须结束，才能开始下一轮。迟到的注销按键位生效。
const registering = new Map<string, Promise<void>>();

function bindGlobalShortcut(id: string, shortcut: string, onPress: () => void) {
  let active = true;
  let registered = false;
  cleanup(() => {
    active = false;
    if (registered) GlobalShortcut.unregister(shortcut);
  });
  setStatus(id, '正在注册…');

  async function register() {
    if (!active) return;
    try {
      const success = await GlobalShortcut.register(shortcut, () => {
        if (active) onPress();
      });
      if (!active) {
        if (success) GlobalShortcut.unregister(shortcut);
        return;
      }
      registered = success;
      setStatus(
        id,
        success
          ? '已启用'
          : '注册失败：组合键可能已被占用，或当前平台不支持。请更换组合键。',
      );
    } catch {
      if (active) setStatus(id, '注册失败，请重新录入快捷键后重试。');
    }
  }

  const key = keymap.label(shortcut);
  const previous = registering.get(key);
  const current = (previous ? previous.then(register) : register()).finally(
    () => {
      if (registering.get(key) === current) registering.delete(key);
    },
  );
  registering.set(key, current);
}

export function setupShortcuts(loaded: Promise<AppSettings>) {
  let disposed = false;
  cleanup(() => {
    disposed = true;
    // 根组件卸载时取消进行中的识别，避免迟到结果。
    cancelOcr();
  });
  void loaded.catch((error) => {
    if (!disposed) {
      const message =
        error instanceof SettingsError
          ? error.message
          : '无法读取快捷键配置，未启用。';
      for (const action of shortcutActions) {
        if (action.scope === 'global') setStatus(action.id, message);
      }
    }
  });

  effect(() => {
    if (shortcutRecording()) return;
    const window = Window.get(translateWindowId);
    const state = window?.state();
    if (!window || !state?.visible || !state.focused) return;

    let lastEscape = -Infinity;
    return keymap.bind(
      'escape',
      () => {
        const now = performance.now();
        if (now - lastEscape <= doubleEscapeIntervalMs) {
          lastEscape = -Infinity;
          window.hide();
        } else lastEscape = now;
      },
      // 单按 Esc 仍交给弹层或输入控件处理。
      { when: 'always', passThrough: true },
    );
  });

  for (const action of shortcutActions) {
    const keystroke = computed(() => {
      const bindings = currentSettings()?.shortcuts;
      if (!bindings) return;
      if (action.id === 'hide-translate') {
        if (platform.os !== 'macos') return;
        // 用户已分配的组合优先，包括 mod+w 等别名。
        const label = keymap.label(action.keystroke);
        if (
          bindings.some(
            ({ enabled, keystroke }) =>
              enabled &&
              keystroke !== null &&
              keymap.label(keystroke) === label,
          )
        ) {
          return;
        }
        return action.keystroke;
      }
      const binding = bindings.find(({ id }) => id === action.id);
      if (binding?.enabled) return binding.keystroke;
    });

    effect(() => {
      const shortcut = keystroke();
      const recording = shortcutRecording();
      if (!shortcut) {
        if (action.scope === 'global' && currentSettings()) {
          setStatus(action.id, shortcut === null ? '未绑定' : '已关闭');
        }
        return;
      }
      if (recording) {
        if (action.scope === 'global') {
          setStatus(action.id, '录入期间已暂停');
        }
        return;
      }
      if (action.scope !== 'global') {
        const state = Window.get(action.scope)?.state();
        // keymap 绑定共享应用 engine，失焦时解绑，避免截获其他窗口的按键。
        if (!state?.visible || !state.focused) return;
        return keymap.bind(shortcut, action.run, { when: 'always' });
      }

      bindGlobalShortcut(action.id, shortcut, action.run);
    });
  }
}
