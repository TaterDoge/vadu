import { signal } from 'nsh';
import * as native from 'nsh/updater';

import { Settings } from '../settings';
import { defaultUpdater, type UpdatePreferences } from '../settings/updater';

type Client = Pick<
  typeof native,
  | 'checkForUpdate'
  | 'downloadUpdate'
  | 'installAndRestart'
  | 'installOnQuit'
  | 'shellInfo'
>;
type Phase =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'scheduled'
  | 'skipped';
export const preferences = () => Settings.current()?.updater ?? defaultUpdater;

// NSH 的下载与安装使用最近一次检查的结果，所有窗口和托盘共用同一个实例。
export function createUpdater(
  client: Client,
  options: () => UpdatePreferences,
) {
  const phase = signal<Phase>('idle');
  const update = signal<native.AppUpdate | null>(null);
  const progress = signal<native.UpdateProgress>({ received: 0 });
  const error = signal('');
  let transfer: AbortController | undefined;
  const canCheck = () =>
    ['idle', 'current', 'available', 'skipped'].includes(phase());

  async function check(background = false) {
    if (!canCheck()) return;
    if (!client.shellInfo().version) {
      if (!background) error.set('请在已打包的 Vadu 中检查更新。');
      return;
    }
    phase.set('checking');
    error.set('');
    update.set(null);
    try {
      const result = await client.checkForUpdate({ locale: 'zh-CN' });
      const prefs = options();
      if (
        !result ||
        (background &&
          (!prefs.autoCheck || prefs.skippedVersion === result.version))
      ) {
        phase.set(background ? 'idle' : 'current');
        return true;
      }
      update.set(result);
      phase.set('available');
      if (background && prefs.autoDownload && result.canInstall)
        await download();
      return true;
    } catch {
      phase.set('idle');
      if (!background) error.set('检查失败，请检查网络或前往发布页面查看。');
      return false;
    }
  }

  async function download() {
    if (phase() !== 'available' || !update()?.canInstall) return;
    error.set('');
    progress.set({ received: 0 });
    const controller = new AbortController();
    transfer = controller;
    phase.set('downloading');
    try {
      await client.downloadUpdate((value) => progress.set(value), {
        signal: controller.signal,
      });
      phase.set('ready');
    } catch {
      if (!controller.signal.aborted) error.set('下载或校验失败，请重试。');
      phase.set('available');
    } finally {
      transfer = undefined;
    }
  }

  async function install(onQuit: boolean) {
    if (phase() !== 'ready' && !(phase() === 'scheduled' && !onQuit)) return;
    const previous = phase();
    phase.set('installing');
    error.set('');
    try {
      if (onQuit) {
        await client.installOnQuit();
        phase.set('scheduled');
      } else await client.installAndRestart();
    } catch {
      phase.set(previous);
      error.set('安装失败，请重试或前往发布页面手动安装。');
    }
  }

  async function skip() {
    const found = update();
    if (!found || phase() !== 'available') return;
    await Settings.setUpdater({ skippedVersion: found.version });
    if (update() === found && phase() === 'available') {
      update.set(null);
      error.set('');
      phase.set('skipped');
    }
  }
  return {
    phase,
    update,
    error,
    progress,
    canCheck,
    check,
    download,
    cancel: () => transfer?.abort(),
    install,
    skip,
  };
}

export const updater = createUpdater(native, preferences);
