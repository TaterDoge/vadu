import { cleanup, signal } from 'nsh';

import { settingsErrorMessage } from '../../../feature/settings';

export function useSettingsPage(fallback = '无法访问配置，请稍后重试。') {
  const ready = signal(false);
  const error = signal('');
  let mounted = true;

  cleanup(() => {
    mounted = false;
  });

  function report(cause: unknown) {
    if (mounted) error.set(settingsErrorMessage(cause, fallback));
  }

  function load(action: () => Promise<unknown>) {
    void action().then(() => {
      if (mounted) ready.set(true);
    }, report);
  }

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      if (mounted) error.set('');
      return true;
    } catch (cause) {
      report(cause);
      return false;
    }
  }

  return { ready, error, load, run };
}
