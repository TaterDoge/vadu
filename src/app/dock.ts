import { appInfo, computed, effect, platform, signal, untracked } from 'nsh';
import { Dock } from 'vadu-pointer';

import { Settings } from '../feature/settings';

export const dockSupported = platform.os === 'macos';
const status = signal<'idle' | 'busy' | 'failed'>('idle');
export const dockBusy = () => status() === 'busy';
export const dockFailed = () => status() === 'failed';

export function setupDock() {
  if (!dockSupported) return;
  if (!appInfo().development) void Dock.useBundleIcon().catch(() => {});
  const visible = computed(
    () => Settings.current()?.general.showDockIcon ?? true,
  );
  let requested = true;

  effect(() => {
    const next = visible();
    if (next === requested) return;
    requested = next;
    let active = true;
    // 只接受当前请求的结果，避免迟到的原生回调提前解除开关的禁用状态。
    void untracked(async () => {
      status.set('busy');
      try {
        const success = await Dock.setVisible(next);
        if (active) status.set(success ? 'idle' : 'failed');
      } catch {
        if (active) status.set('failed');
      }
    });
    return () => {
      active = false;
    };
  });
}
