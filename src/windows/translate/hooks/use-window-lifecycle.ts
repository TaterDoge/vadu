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
  let focus: 'active' | 'panel' | null = null;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    handlers.onClose();
  }

  effect(() => {
    const level = pinned() ? 'aboveDock' : 'floating';
    untracked(() => window.set({ level }));
  });

  effect(() => {
    const shown = visible();
    if (closed || shown === wasVisible) return;
    wasVisible = shown;
    if (!shown) focus = null;
    untracked(shown ? handlers.onShow : handlers.onHide);
  });

  effect(() => {
    const state = window.state();
    if (closed || !state?.visible) return;
    const active = lifecycle() === 'active';
    if (state.focused) {
      if (active) focus = 'active';
      else focus ??= 'panel';
      if (active || focus === 'panel') return;
    }
    if (!focus || pinned()) return;
    const next = focusedWindow();
    if (!next || next.id === window.id) {
      if (active) return;
      if (!state.focused) {
        // 原生弹层接管键盘时，先收到面板失焦，再收到所属窗口重新聚焦。
        focus = 'panel';
        const frame = requestAnimationFrame(() => {
          if (!closed && visible() && !pinned() && !window.state()?.focused)
            window.hide();
        });
        return () => cancelAnimationFrame(frame);
      }
    }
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
