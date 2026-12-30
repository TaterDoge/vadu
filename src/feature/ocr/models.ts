import process from 'process';

import { signal } from 'nsh';
import { Ocr } from 'vadu-ocr';

export function modelCacheDirectory(): string {
  if (!process.dataDir) {
    throw Object.assign(new Error('OCR 模型缓存不可用'), {
      code: 'ERR_VADU_OCR_MODEL_CACHE',
    });
  }
  return `${process.dataDir}/ocr-models/rusto`;
}

type Phase = 'idle' | 'base' | 'extra' | 'ready' | 'failed' | 'partial';

export function createModelLoader(
  ensure: (extra: boolean, report: (percent: number) => void) => Promise<void>,
) {
  const phase = signal<Phase>('idle');
  const progress = signal<number | null>(null);
  const report = (percent: number) => progress.set(percent);
  let base: Promise<void> | undefined;
  // 快捷键复用启动任务。取消框选不取消应用级下载。
  function waitForBase() {
    if (!base) {
      phase.set('base');
      base = Promise.resolve()
        .then(() => ensure(false, report))
        .catch((error) => {
          base = undefined;
          phase.set('failed');
          throw error;
        });
      void base.then(downloadExtra, () => {});
    }
    return base;
  }

  async function downloadExtra() {
    phase.set('extra');
    try {
      await ensure(true, report);
      progress.set(null);
      phase.set('ready');
    } catch {
      phase.set('partial');
    }
  }

  function start() {
    if (phase() === 'partial') void downloadExtra();
    else void waitForBase();
  }
  function checkOnFocus() {
    if (phase() === 'base' || phase() === 'extra') return;
    // 已安装的用户可能在运行期间清理缓存，重新聚焦时也要检查。
    base = undefined;
    progress.set(null);
    start();
  }
  return { phase, progress, start, checkOnFocus, waitForBase };
}

export const ocrModels = createModelLoader((extra, report) =>
  Ocr.ensureModels(modelCacheDirectory(), extra, report),
);
