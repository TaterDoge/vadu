import { randomUUID } from 'crypto';
import process from 'process';

import { Clipboard } from 'nsh';
import { Application } from 'nsh/desktop';
import { type CaptureOutput, Ocr } from 'vadu-ocr';

import { detectLanguage } from '../../language-detection';
import { captureScreenRegion } from '../../windows/ocr/OcrCaptureOverlay';
import { beginOcrTranslation } from '../../windows/translate/TranslateWindow';
import { Settings } from '../settings';
import { resolveAutomaticTarget } from '../settings/general/config';
import { notifyOcrFailure } from './errors';

export type OcrAction = 'ocr-translate' | 'ocr-copy';
type OcrResult = Awaited<ReturnType<typeof Ocr.recognize>>;

class OcrFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** 运行期替换点：测试覆盖原生截图、推理、取消和结果交付。 */
export const ocrRuntime = {
  capture: captureScreenRegion as (
    signal?: AbortSignal,
  ) => Promise<CaptureOutput | null>,
  cacheDirectory: modelCacheDirectory,
  prepare: (cacheDir: string, requestId: string) =>
    Ocr.prepare(cacheDir, requestId),
  recognize: (
    cacheDir: string,
    png: Uint8Array,
    preserveLayout: boolean,
    requestId: string,
  ): Promise<OcrResult> =>
    Ocr.recognize(cacheDir, png, preserveLayout, requestId),
  cancelNative: (requestId: string) => Ocr.cancel(requestId),
  copy: (text: string) => Clipboard.writeText(text),
  notify: notifyOcrFailure as (cause: unknown) => Promise<void>,
};

type OcrRun = {
  controller: AbortController;
  requestId: string;
  nativePending: boolean;
  detachQuit?: () => void;
};

let activeRun: OcrRun | undefined;

/** 应用退出、浮窗隐藏与卸载共用同一取消路径。 */
export function cancelOcr(): void {
  const run = activeRun;
  if (!run) return;
  activeRun = undefined;
  run.controller.abort();
  if (run.nativePending) ocrRuntime.cancelNative(run.requestId);
  run.detachQuit?.();
}

// 只在识别进行期间监听退出；测试及部分宿主不提供该事件。
function watchQuit() {
  try {
    return Application.on('quit', cancelOcr);
  } catch {
    return undefined;
  }
}

async function loadOcrSettings() {
  try {
    return await Settings.load();
  } catch {
    throw new OcrFailure('ERR_VADU_OCR_CONFIG');
  }
}

function modelCacheDirectory(): string {
  if (!process.dataDir) {
    throw new OcrFailure('ERR_VADU_OCR_MODEL_CACHE');
  }
  return `${process.dataDir}/ocr-models/rusto`;
}

async function copyResult(text: string): Promise<void> {
  let outcome: Awaited<ReturnType<typeof ocrRuntime.copy>>;
  try {
    outcome = await ocrRuntime.copy(text);
  } catch {
    throw new OcrFailure('ERR_VADU_OCR_CLIPBOARD');
  }
  if (outcome === 'failed') throw new OcrFailure('ERR_VADU_OCR_CLIPBOARD');
}

export async function runOcrAction(action: OcrAction): Promise<void> {
  if (activeRun) return;
  const controller = new AbortController();
  const { signal } = controller;
  const run: OcrRun = {
    controller,
    requestId: randomUUID(),
    nativePending: false,
  };
  activeRun = run;
  run.detachQuit = watchQuit();
  let preserveLayout: boolean | undefined;
  let failure: unknown = null;
  let screenshot: Uint8Array | undefined;
  let finishTranslation: ReturnType<typeof beginOcrTranslation> | undefined;

  function stale() {
    return (
      signal.aborted ||
      (preserveLayout !== undefined &&
        Settings.current()?.ocr.preserveLayout !== preserveLayout)
    );
  }

  try {
    const settings = await loadOcrSettings();
    if (stale()) return;
    preserveLayout = settings.ocr.preserveLayout;
    const cacheDir = ocrRuntime.cacheDirectory();
    // 模型下载与初始化先完成，避免等待期间持有任何截图。
    run.nativePending = true;
    try {
      await ocrRuntime.prepare(cacheDir, run.requestId);
    } finally {
      run.nativePending = false;
    }
    if (stale()) return;

    const shot = await ocrRuntime.capture(signal);
    screenshot = shot?.png;
    if (!screenshot || stale()) return;
    if (action === 'ocr-translate') {
      finishTranslation = beginOcrTranslation(signal, cancelOcr);
      if (stale()) return;
    }

    let result: OcrResult;
    run.nativePending = true;
    try {
      result = await ocrRuntime.recognize(
        cacheDir,
        screenshot,
        preserveLayout,
        run.requestId,
      );
    } finally {
      run.nativePending = false;
      screenshot.fill(0);
      screenshot = undefined;
    }
    if (stale()) return;
    const text = preserveLayout ? result.text : result.text.trim();
    if (!text.trim()) throw new OcrFailure('ERR_VADU_OCR_EMPTY');

    if (finishTranslation) {
      const general = Settings.current()?.general ?? settings.general;
      const target = resolveAutomaticTarget(detectLanguage(text), general);
      finishTranslation({ text, preserveLayout, target });
    } else await copyResult(text);
  } catch (cause) {
    if (!stale()) failure = cause;
  } finally {
    finishTranslation?.();
    screenshot?.fill(0);
    if (activeRun === run) {
      activeRun = undefined;
      run.detachQuit?.();
    }
  }

  if (failure) await ocrRuntime.notify(failure);
}
