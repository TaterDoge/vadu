import { randomUUID } from 'crypto';
import process from 'process';

import { Clipboard } from 'nsh';
import { Application } from 'nsh/desktop';
import { type CaptureOutput, Ocr } from 'vadu-ocr';

import { detectLanguage } from '../../language-detection';
import { captureScreenRegion } from '../../windows/ocr/OcrCaptureOverlay';
import { beginOcrTranslation } from '../../windows/translate/TranslateWindow';
import { Settings } from '../settings';
import { defaultGeneral } from '../settings/general/config';
import { defaultOcr } from '../settings/ocr/config';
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

let busy = false;
let generation = 0;
let activeController: AbortController | null = null;
let activeRequestId: string | null = null;
let activeConfig: string | null = null;
let detachQuit: (() => void) | null = null;

/** 只在识别进行期间监听退出，避免常驻钩子影响宿主生命周期。 */
function watchQuit() {
  try {
    detachQuit = Application.on('quit', cancelOcr);
  } catch {
    detachQuit = null;
  }
}

function unwatchQuit() {
  detachQuit?.();
  detachQuit = null;
}

export function isOcrBusy(): boolean {
  return busy;
}

/** 配置变更、应用退出与卸载共用同一取消路径。 */
export function cancelOcr(): void {
  if (!busy) return;
  generation++;
  activeController?.abort();
  activeController = null;
  if (activeRequestId) ocrRuntime.cancelNative(activeRequestId);
  activeRequestId = null;
  activeConfig = null;
  busy = false;
  unwatchQuit();
}

function currentConfig(): string {
  const ocr = Settings.current()?.ocr;
  return ocr ? JSON.stringify(ocr) : '';
}

function stale(current: number): boolean {
  return (
    current !== generation ||
    activeController?.signal.aborted === true ||
    (activeConfig !== null && currentConfig() !== activeConfig)
  );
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
  if (busy) return;
  busy = true;
  watchQuit();
  const current = ++generation;
  const controller = new AbortController();
  activeController = controller;
  const requestId = randomUUID();
  activeRequestId = requestId;
  let failure: unknown = null;
  let screenshot: Uint8Array | null = null;
  let finishTranslation: ReturnType<typeof beginOcrTranslation> | undefined;

  try {
    try {
      await Settings.read();
    } catch {
      throw new OcrFailure('ERR_VADU_OCR_CONFIG');
    }
    if (stale(current)) return;
    activeConfig = currentConfig();

    const preserveLayout = (Settings.current()?.ocr ?? defaultOcr)
      .preserveLayout;
    const cacheDir = ocrRuntime.cacheDirectory();
    // 模型下载与初始化先完成，避免等待期间持有任何截图。
    await ocrRuntime.prepare(cacheDir, requestId);
    if (stale(current)) return;

    const shot = await ocrRuntime.capture(controller.signal);
    screenshot = shot?.png ?? null;
    if (!screenshot || stale(current)) return;
    if (action === 'ocr-translate') {
      finishTranslation = beginOcrTranslation(controller.signal, cancelOcr);
      if (stale(current)) return;
    }

    let result: OcrResult;
    try {
      result = await ocrRuntime.recognize(
        cacheDir,
        screenshot,
        preserveLayout,
        requestId,
      );
    } finally {
      screenshot.fill(0);
      screenshot = null;
      if (current === generation) activeRequestId = null;
    }
    if (stale(current)) return;
    const text = preserveLayout ? result.text : result.text.trim();
    if (!text.trim()) throw new OcrFailure('ERR_VADU_OCR_EMPTY');

    if (finishTranslation) {
      const general = Settings.current()?.general ?? defaultGeneral;
      const target =
        detectLanguage(text) === general.defaultTargetLanguage
          ? general.secondTargetLanguage
          : general.defaultTargetLanguage;
      finishTranslation({ text, preserveLayout, target });
    } else await copyResult(text);
  } catch (cause) {
    if (!stale(current)) failure = cause;
  } finally {
    finishTranslation?.();
    screenshot?.fill(0);
    if (current === generation) {
      busy = false;
      activeController = null;
      activeRequestId = null;
      activeConfig = null;
      unwatchQuit();
    }
  }

  if (failure) await ocrRuntime.notify(failure);
}
