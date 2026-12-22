import { cleanup, Storage } from 'nsh';
import { shellInfo } from 'nsh/updater';

import { Settings } from '../feature/settings';
import { updater } from '../feature/updater';

const lastCheckKey = 'vadu.updater.lastCheck';
export function setupUpdater() {
  if (!shellInfo().version) return;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let last = 0;
  async function tick() {
    const options = Settings.current()?.updater;
    const now = Date.now();
    if (
      options?.autoCheck &&
      updater.canCheck() &&
      (now < last || now - last >= options.intervalMinutes * 60000)
    ) {
      last = now;
      void Storage.setItem(lastCheckKey, String(last)).catch(() => {});
      await updater.check(true);
    }
    if (!stopped) timer = setTimeout(tick, 60000);
  }
  void Storage.getItem(lastCheckKey)
    .catch(() => null)
    .then((value) => {
      last = Number(value) || 0;
      if (!stopped) timer = setTimeout(tick, 15000);
    });
  cleanup(() => {
    stopped = true;
    clearTimeout(timer);
  });
}
