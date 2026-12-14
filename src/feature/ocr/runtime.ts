import { randomUUID } from 'crypto';
import process from 'process';

import { Clipboard } from 'nsh';
import { Application } from 'nsh/desktop';
import { type CaptureOutput, Ocr } from 'vadu-ocr';

import { detectLanguage } from '../../language-detection';
import { captureScreenRegion } from '../../windows/ocr/OcrCaptureOverlay';
import { showScreenRecordingPermissionDialog } from '../../windows/ocr/screen-recording-permission';
import { beginOcrTranslation } from '../../windows/translate/open';
import { screenRecordingPermissionMissing } from '../permissions/screen-recording';
import { Settings } from '../settings';
import { resolveAutomaticTarget } from '../settings/general/config';
import { notifyOcrFailure } from './errors';

export type OcrAction = 'ocr-translate' | 'ocr-copy';

class OcrFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** 运行期替换点：测试覆盖原生截图、推理、取消和结果交付。 */
export const ocrRuntime = {
  capture: captureScreenRegion as (
    signal?: AbortSignal,
    onCaptureReady?: () => void,
  ) => Promise<CaptureOutput | null>,
  cacheDirectory: modelCacheDirectory,
  prepare: (cacheDir: string, requestId: string) =>
    Ocr.prepare(cacheDir, requestId),
  recognize: (
    cacheDir: string,
    png: Uint8Array,
    requestId: string,
  ): Promise<string> => Ocr.recognize(cacheDir, png, requestId),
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
  let failure: unknown = null;
  let screenshot: Uint8Array | undefined;
  let finishTranslation: ReturnType<typeof beginOcrTranslation> | undefined;

  function stale() {
    return signal.aborted;
  }

  try {
    if (await screenRecordingPermissionMissing()) {
      await showScreenRecordingPermissionDialog();
      return;
    }
    const preparation = (async () => {
      const settings = await loadOcrSettings();
      if (stale()) return null;
      const cacheDir = ocrRuntime.cacheDirectory();
      // 模型准备与框选并行，截图前等待模型就绪，避免长时间持有截图。
      run.nativePending = true;
      try {
        await ocrRuntime.prepare(cacheDir, run.requestId);
      } finally {
        run.nativePending = false;
      }
      return { settings, cacheDir };
    })();
    // 框选结束就开窗；模型准备与裁切在后台继续，结果异步回填。
    const onCaptureReady = () => {
      if (action === 'ocr-translate' && !stale()) {
        finishTranslation = beginOcrTranslation(signal, cancelOcr);
      }
    };
    const capture = ocrRuntime.capture(signal, onCaptureReady).then((shot) => {
      if (!shot) {
        if (!stale()) cancelOcr();
        return null;
      }
      if (stale()) {
        shot.png.fill(0);
        return null;
      }
      screenshot = shot.png;
      return shot;
    });

    const [shot, prepared] = await Promise.all([capture, preparation]);
    if (!shot || stale() || !prepared) return;
    const png = shot.png;
    screenshot = png;

    let result: string;
    run.nativePending = true;
    try {
      result = await ocrRuntime.recognize(
        prepared.cacheDir,
        png,
        run.requestId,
      );
    } finally {
      run.nativePending = false;
      png.fill(0);
      screenshot = undefined;
    }
    if (stale()) return;
    if (!result.trim()) throw new OcrFailure('ERR_VADU_OCR_EMPTY');

    if (finishTranslation) {
      const general = Settings.current()?.general ?? prepared.settings.general;
      const target = resolveAutomaticTarget(detectLanguage(result), general);
      finishTranslation({ text: result, target });
    } else await copyResult(result);
  } catch (cause) {
    if (!stale()) {
      failure = cause;
      controller.abort();
      if (run.nativePending) ocrRuntime.cancelNative(run.requestId);
    }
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
