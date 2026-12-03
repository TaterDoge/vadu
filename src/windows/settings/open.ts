import { signal } from 'nsh';
import { Window } from 'nsh/desktop';

export const settingsOpen = signal(false);

type ResumeTranslation = (position: 'center' | 'pointer') => void;
export const permissionGuide = signal<{
  resume: ResumeTranslation;
  hideOnFinish: boolean;
} | null>(null);

export function openPermissionGuide(resume: ResumeTranslation) {
  // 若仅为本次唤起才打开设置，完成或取消后恢复原来的隐藏状态。
  const hideOnFinish =
    permissionGuide()?.hideOnFinish ?? !Window.get('main')?.state()?.visible;
  permissionGuide.set({ resume, hideOnFinish });
  openSettings();
}

export function finishPermissionGuide(position?: 'center' | 'pointer') {
  const guide = permissionGuide();
  permissionGuide.set(null);
  if (guide?.hideOnFinish) hideSettings();
  if (position) guide?.resume(position);
}

export function openSettings() {
  settingsOpen.set(true);
  Window.get('main')?.focus();
}

export function hideSettings() {
  permissionGuide.set(null);
  Window.get('main')?.hide();
}
