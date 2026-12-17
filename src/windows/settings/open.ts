import { signal } from 'nsh';
import { Window } from 'nsh/desktop';

export const settingsOpen = signal(false);

// 系统文件对话框等外部面板会让主窗失焦；挂起期间不因失焦隐藏窗口，
// 否则附属在窗口上的对话框会被一起取消。
let focusHolds = 0;

export function holdSettingsFocus() {
  focusHolds++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    focusHolds--;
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
  if (focused) return;
  hideTimer = setTimeout(() => {
    hideTimer = undefined;
    if (settingsFocusHeld() || Window.get('main')?.state()?.focused) return;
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
