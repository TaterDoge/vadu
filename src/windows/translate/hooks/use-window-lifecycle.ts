import { cleanup, effect, lifecycle, untracked } from 'nsh';
import { currentWindow, focusedWindow } from 'nsh/desktop';

import type { TranslateWindowStore } from '../translate-window-store';

type WindowHandlers = {
  onShow: () => void;
  onHide: () => void;
  onClose: () => void;
};

export function useWindowLifecycle(
  pinned: TranslateWindowStore['pinned'],
  handlers: WindowHandlers,
) {
  const window = currentWindow();
  const visible = () => window.state()?.visible === true;
  let wasVisible = false;
  let hadFocus = false;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    handlers.onClose();
  }

  effect(() => window.set({ level: pinned() ? 'aboveDock' : 'floating' }));

  effect(() => {
    const shown = visible();
    if (closed || shown === wasVisible) return;
    wasVisible = shown;
    if (!shown) hadFocus = false;
    untracked(shown ? handlers.onShow : handlers.onHide);
  });

  effect(() => {
    const state = window.state();
    if (closed || !state?.visible) return;
    const active = lifecycle() === 'active';
    if (active && state.focused) {
      hadFocus = true;
      return;
    }
    if (!hadFocus || pinned()) return;
    // 原生弹层交接键盘时应用仍活跃，短暂没有聚焦窗口。
    const next = focusedWindow();
    if (active && (!next || next.id === window.id)) return;
    window.hide();
  });

  cleanup(window.on('close', close));
  cleanup(() => {
    close();
    pinned.set(false);
  });

  return {
    visible,
    pinned: () => pinned(),
    togglePin: () => pinned.update((value) => !value),
  };
}
