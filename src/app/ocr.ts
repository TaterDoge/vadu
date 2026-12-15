import { randomUUID } from 'crypto';
import process from 'process';

import { Clipboard } from 'nsh';
import { Application } from 'nsh/desktop';
import { Ocr, ScreenCapture } from 'vadu-ocr';

import { detectLanguage } from '../feature/language/detection';
import { notifyOcrFailure } from '../feature/ocr/errors';
import { screenRecordingPermissionMissing } from '../feature/permissions/screen-recording';
import { Settings } from '../feature/settings';
import { resolveAutomaticTarget } from '../feature/settings/general/config';
import {
  captureScreenRegion,
  type FrozenRegion,
} from '../windows/ocr/OcrCaptureOverlay';
import { showScreenRecordingPermissionDialog } from '../windows/ocr/screen-recording-permission';
import { beginOcrTranslation } from '../windows/translate/open';

type OcrAction = 'ocr-translate' | 'ocr-copy';

class OcrFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** 运行期替换点：测试覆盖原生截图、推理、取消和结果交付。 */
export const ocrRuntime = {
  capture: captureScreenRegion,
  cacheDirectory: modelCacheDirectory,
  prepare: (cacheDir: string, engine: string, requestId: string) =>
    Ocr.prepare(cacheDir, engine, requestId),
  recognize: (
    cacheDir: string,
    shot: FrozenRegion,
    engine: string,
    requestId: string,
  ): Promise<string> =>
    Ocr.recognize(cacheDir, shot.id, shot.region, engine, requestId),
  release: (id: string) => ScreenCapture.releaseFrozen(id),
  cancelNative: (requestId: string) => Ocr.cancel(requestId),
  copy: (text: string) => Clipboard.writeText(text),
  notify: notifyOcrFailure,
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

async function prepareModel(run: OcrRun) {
  const settings = await loadOcrSettings();
  run.controller.signal.throwIfAborted();
  const engine = settings.general.ocrEngine;
  const cacheDir = engine === 'rusto' ? ocrRuntime.cacheDirectory() : '';
  run.nativePending = true;
  try {
    await ocrRuntime.prepare(cacheDir, engine, run.requestId);
    return { settings, cacheDir };
  } finally {
    run.nativePending = false;
  }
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
  let frozenId: string | undefined;
  let finishTranslation: ReturnType<typeof beginOcrTranslation> | undefined;

  try {
    const missingPermission = await screenRecordingPermissionMissing();
    if (signal.aborted) return;
    if (missingPermission) {
      await showScreenRecordingPermissionDialog();
      return;
    }
    const preparation = prepareModel(run);
    // 框选结束就开窗；模型准备与裁切在后台继续，结果异步回填。
    const onCaptureReady = () => {
      if (action === 'ocr-translate' && !signal.aborted) {
        finishTranslation = beginOcrTranslation(signal, cancelOcr);
      }
    };
    const capture = ocrRuntime.capture(signal, onCaptureReady).then((shot) => {
      if (!shot) {
        if (!signal.aborted) cancelOcr();
        return null;
      }
      if (signal.aborted) {
        ocrRuntime.release(shot.id);
        return null;
      }
      frozenId = shot.id;
      return shot;
    });

    const [shot, prepared] = await Promise.all([capture, preparation]);
    if (!shot || signal.aborted) return;

    let result: string;
    run.nativePending = true;
    try {
      result = await ocrRuntime.recognize(
        prepared.cacheDir,
        shot,
        prepared.settings.general.ocrEngine,
        run.requestId,
      );
    } finally {
      run.nativePending = false;
    }
    if (signal.aborted) return;
    if (!result.trim()) throw new OcrFailure('ERR_VADU_OCR_EMPTY');

    if (finishTranslation) {
      const general = Settings.current()?.general ?? prepared.settings.general;
      const target = resolveAutomaticTarget(detectLanguage(result), general);
      finishTranslation({ text: result, target });
    } else await copyResult(result);
  } catch (cause) {
    if (!signal.aborted) {
      failure = cause;
      cancelOcr();
    }
  } finally {
    finishTranslation?.();
    if (frozenId) ocrRuntime.release(frozenId);
    if (activeRun === run) {
      activeRun = undefined;
      run.detachQuit?.();
    }
  }

  if (failure) await ocrRuntime.notify(failure);
}
