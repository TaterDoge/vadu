import { keymap } from 'nsh';
import {
  type Display,
  displays,
  GlobalShortcut,
  type WindowRef,
  windows,
} from 'nsh/desktop';
import {
  type FrozenCapture,
  type FrozenDisplay,
  ScreenCapture,
  type ScreenRegion,
} from 'vadu-ocr';

import { openCaptureOverlay, showCaptureCompletion } from './OcrCaptureOverlay';
import { createSelection, type SelectionResult } from './selection';

// 取图和窗口恢复结束后才允许下一次框选。
let cancelSelection: (() => void) | undefined;

export function cancelOcrCapture() {
  cancelSelection?.();
}

function findFrozenDisplay(
  display: Display,
  frozen: FrozenDisplay[],
): FrozenDisplay | undefined {
  const { origin, size } = display.bounds;
  return frozen.find(
    (item) =>
      Math.abs(item.x - origin.x) < 1 &&
      Math.abs(item.y - origin.y) < 1 &&
      Math.abs(item.pointWidth - size.width) < 1 &&
      Math.abs(item.pointHeight - size.height) < 1 &&
      Math.abs(item.scale - display.scaleFactor) < 0.01,
  );
}

function closeWindow(window: WindowRef): Promise<boolean> {
  const before = window.state();
  if (!before || !before.visible) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    let off: (() => void) | null = null;
    const finish = (closed: boolean) => {
      if (settled) return;
      settled = true;
      off?.();
      resolve(closed);
    };
    try {
      off = window.on('close', () => finish(true));
      window.close();
      if (!window.state()?.visible) finish(true);
    } catch {
      finish(false);
    }
  });
}

async function hideAppWindows(
  restoreWindows: Set<WindowRef>,
  cancelled: () => boolean,
): Promise<void> {
  const visible = windows().filter((window) => window.state()?.visible);
  for (const window of visible) {
    // 设置只由用户主动重新打开，不随截图结束回显。
    if (!window.main) restoreWindows.add(window);
    window.hide();
  }

  // 全屏等原生过渡可能延迟隐藏。窗口仍可见时不能取图。
  const deadline = Date.now() + 2000;
  while (!cancelled() && windows().some((window) => window.state()?.visible)) {
    if (Date.now() >= deadline) {
      throw Object.assign(new Error('Unable to hide windows for capture'), {
        code: 'ERR_VADU_OCR_CAPTURE_FAILED',
      });
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 16));
  }
}

export type FrozenRegion = { id: string; region: ScreenRegion };

export async function captureScreenRegion(
  signal?: AbortSignal,
  onCaptureReady?: () => void,
): Promise<FrozenRegion | null> {
  if (cancelSelection || signal?.aborted) return null;
  const available = displays();
  if (available.length === 0) return null;

  const selection = createSelection();
  const overlays: WindowRef[] = [];
  const restoreWindows = new Set<WindowRef>();
  let unbindEscape: (() => void) | undefined;
  let globalEscapeRegistered = false;
  let frozen: FrozenCapture | undefined;
  cancelSelection = selection.cancel;

  try {
    let result: SelectionResult | null;
    let closed: boolean;
    try {
      unbindEscape = keymap.bind('escape', selection.cancel, { scope: 'app' });
      signal?.addEventListener('abort', selection.cancel, { once: true });
      try {
        globalEscapeRegistered = await GlobalShortcut.register(
          'escape',
          selection.cancel,
        );
      } catch {
        // 局内按键和鼠标仍可取消框选。
      }
      if (selection.done()) return null;
      await hideAppWindows(restoreWindows, selection.done);
      if (selection.done()) return null;

      // 先冻结当前屏幕；之后框选和模型准备期间画面变化都不影响 OCR。
      frozen = await ScreenCapture.freeze();
      if (selection.done()) return null;
      const snapshots = [];
      for (const display of available) {
        const snapshot = findFrozenDisplay(display, frozen.displays);
        if (!snapshot) return null;
        snapshots.push({ display, snapshot });
      }

      for (const { display, snapshot } of snapshots) {
        const window = openCaptureOverlay(display, snapshot, selection);
        overlays.push(window);
        window.on('close', selection.cancel);
      }
      result = await selection.result;
    } finally {
      selection.cancel();
      signal?.removeEventListener('abort', selection.cancel);
      unbindEscape?.();
      if (globalEscapeRegistered) GlobalShortcut.unregister('escape');
      closed = (await Promise.all(overlays.map(closeWindow))).every(Boolean);
    }
    if (!result || !closed || signal?.aborted) return null;

    // 先开窗再裁切：大选区裁切可能耗时数秒，不能推迟翻译浮窗。
    // 裁切只读取冻结帧，此时显示的窗口不会进入识别图像。
    onCaptureReady?.();
    if (signal?.aborted) return null;
    const output = { id: frozen.id, region: result.region };
    frozen = undefined;
    if (!signal?.aborted) {
      try {
        showCaptureCompletion(result);
      } catch {
        // 提示窗失败不应影响截图结果。
      }
    }
    return output;
  } finally {
    if (frozen) ScreenCapture.releaseFrozen(frozen.id);
    try {
      for (const window of restoreWindows) {
        if (window.state()?.visible === false) window.show();
      }
    } finally {
      cancelSelection = undefined;
    }
  }
}
