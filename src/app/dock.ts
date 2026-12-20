import { effect, platform, signal } from 'nsh';
import { Dock } from 'vadu-pointer';

import { Settings } from '../feature/settings';

export const dockSupported = platform.os === 'macos';
export const dockBusy = signal(false);
export const dockFailed = signal(false);

export function setupDock() {
  if (!dockSupported) return;
  let requested = true;

  async function applyVisibility(value: boolean) {
    dockFailed.set(false);
    dockBusy.set(true);
    try {
      dockFailed.set(!(await Dock.setVisible(value)));
    } catch {
      dockFailed.set(true);
    } finally {
      dockBusy.set(false);
    }
  }

  effect(() => {
    const visible = Settings.current()?.general.showDockIcon;
    if (visible === undefined || visible === requested) return;
    requested = visible;
    void applyVisibility(visible);
  });
}
