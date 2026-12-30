import { signal } from 'nsh';
import { Window } from 'nsh/desktop';

import { translateWindowId } from '../translate/translate-window-store';

export const aboutRequested = signal(false);
export const settingsOpen = signal(false);

// 系统面板打开期间暂停失焦隐藏，避免主窗隐藏连带取消面板。
// 同时放下主窗，避免浮动层遮挡系统面板，最后一个面板结束后再恢复。
let focusHolds = 0;

export function holdSettingsFocus({ restoreFocus = false } = {}) {
  cancelPendingHide();
  if (focusHolds === 0) Window.get('main')?.set({ level: 'normal' });
  focusHolds++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    focusHolds--;
    if (focusHolds !== 0) return;
    const main = Window.get('main');
    main?.set({ level: 'floating' });
    // 取消文件对话框后系统可能不归还焦点。仅聚焦仍可见的窗口，避免重开已关闭的设置。
    if (!restoreFocus) return;
    const state = main?.state();
    if (state?.visible && !state.minimized) main?.focus();
  };
}

export function settingsFocusHeld() {
  return focusHolds > 0;
}

// 弹层在窗口之外的原生 panel 里拿键盘时主窗口会先报失焦，
// 等焦点交接结束再按最终状态决定是否隐藏。
const blurSettle = 150;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

function cancelPendingHide() {
  clearTimeout(hideTimer);
  hideTimer = undefined;
}

export function settingsFocusChanged(focused: boolean) {
  cancelPendingHide();
  if (focused || settingsFocusHeld()) return;
  hideTimer = setTimeout(() => {
    hideTimer = undefined;
    if (settingsFocusHeld() || Window.get('main')?.state()?.focused) return;
    // 翻译面板接管键盘时保留主窗，避免隐藏主窗使应用失活、连带收起面板。
    if (Window.get(translateWindowId)?.state()?.focused) return;
    hideSettings();
  }, blurSettle);
}

export function openSettings() {
  cancelPendingHide();
  settingsOpen.set(true);
  Window.get('main')?.focus();
}

export function hideSettings() {
  Window.get('main')?.hide();
}
