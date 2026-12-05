import {
  cleanup,
  computed,
  effect,
  keymap,
  type Point,
  signal,
  Text,
  View,
} from 'nsh';
import {
  type Display,
  displays,
  GlobalShortcut,
  Window,
  type WindowOptions,
  type WindowRef,
  windows,
} from 'nsh/desktop';
import { type CaptureOutput, ScreenCapture, type ScreenRegion } from 'vadu-ocr';

import { Check, Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

type Selection = { origin: Point; current: Point } | null;
type RegionRect = { x: number; y: number; width: number; height: number };
type SelectionFeedback = { id: number; display: Display; point: Point };

const selection = signal<Selection>(null);
const overlayWindows: WindowRef[] = [];
// 窗口恢复前不启动下一次截图，避免两次截图互相显示窗口。
let capturing = false;
let active = false;
let generation = 0;
let resolveSelection:
  | ((region: ScreenRegion | null, feedback: SelectionFeedback | null) => void)
  | null = null;
let unbindEscape: (() => void) | null = null;
let globalEscapeRegistered = false;
let detachAbort: (() => void) | null = null;
let selectionMode: 'mouse' | 'pan' | null = null;

export function isOcrCaptureActive(): boolean {
  return active;
}

function displayRect(display: Display): RegionRect {
  return {
    x: display.bounds.origin.x,
    y: display.bounds.origin.y,
    width: display.bounds.size.width,
    height: display.bounds.size.height,
  };
}

export function selectionRegion(origin: Point, current: Point): RegionRect {
  return {
    x: Math.min(origin.x, current.x),
    y: Math.min(origin.y, current.y),
    width: Math.abs(current.x - origin.x),
    height: Math.abs(current.y - origin.y),
  };
}

export function intersectRegion(
  a: RegionRect,
  b: RegionRect,
): RegionRect | null {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function closeWindow(window: WindowRef): Promise<boolean> {
  const before = window.state();
  if (!before || !before.visible) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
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
    } catch (error) {
      finish(false);
      reject(error);
    }
  });
}

async function closeOverlays(windows: WindowRef[]): Promise<boolean> {
  const closed = await Promise.all(windows.map(closeWindow));
  return closed.every(Boolean);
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

function releaseSelection() {
  unbindEscape?.();
  unbindEscape = null;
  if (globalEscapeRegistered) {
    GlobalShortcut.unregister('escape');
    globalEscapeRegistered = false;
  }
  detachAbort?.();
  detachAbort = null;
  selectionMode = null;
  selection.set(null);
}

export async function cancelOcrCapture(): Promise<void> {
  if (!active) return;
  active = false;
  generation++;
  const windows = overlayWindows.splice(0);
  releaseSelection();
  await closeOverlays(windows).catch(() => false);
  resolveSelection?.(null, null);
  resolveSelection = null;
}

async function submitSelection(
  feedback: SelectionFeedback | null = null,
): Promise<void> {
  if (!active) return;
  const current = selection();
  active = false;
  generation++;
  const windows = overlayWindows.splice(0);
  releaseSelection();
  const closed = await closeOverlays(windows).catch(() => false);

  let region: ScreenRegion | null = null;
  if (closed && current) {
    const rect = selectionRegion(current.origin, current.current);
    if (rect.width >= 1 && rect.height >= 1) {
      region = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }
  }
  resolveSelection?.(region, region ? feedback : null);
  resolveSelection = null;
}

function startSelection(display: Display, point: Point, mode: 'mouse' | 'pan') {
  if (!active) return;
  if (selection() && selectionMode === mode) return;
  const bounds = displayRect(display);
  selectionMode = mode;
  selection.set({
    origin: { x: bounds.x + point.x, y: bounds.y + point.y },
    current: { x: bounds.x + point.x, y: bounds.y + point.y },
  });
}

function updateSelection(display: Display, point: Point) {
  if (!active) return;
  const current = selection();
  if (!current) return;
  const bounds = displayRect(display);
  selection.set({
    origin: current.origin,
    current: { x: bounds.x + point.x, y: bounds.y + point.y },
  });
}

function localSelection(display: Display): RegionRect | null {
  const current = selection();
  if (!current) return null;
  return intersectRegion(
    selectionRegion(current.origin, current.current),
    displayRect(display),
  );
}

function completeSelection(display: Display, point: Point) {
  if (!selection()) return;
  updateSelection(display, point);
  void submitSelection({ id: generation, display, point });
}

function OcrCaptureOverlay(props: { display: Display }) {
  const display = props.display;
  const selectionStyle = computed(() => {
    const local = localSelection(display);
    if (!local) return { display: 'none' as const };
    return {
      position: 'absolute' as const,
      left: local.x - display.bounds.origin.x,
      top: local.y - display.bounds.origin.y,
      width: local.width,
      height: local.height,
      borderWidth: 2,
      borderColor: '#ffffff',
      borderStyle: 'dashed' as const,
      backgroundColor: '#38bdf855',
      zIndex: 2,
    };
  });

  cleanup(() => {
    if (active) void cancelOcrCapture();
  });

  effect(() => {
    const current = displays().find((item) => item.id === display.id);
    if (
      !current ||
      current.bounds.origin.x !== display.bounds.origin.x ||
      current.bounds.origin.y !== display.bounds.origin.y ||
      current.bounds.size.width !== display.bounds.size.width ||
      current.bounds.size.height !== display.bounds.size.height ||
      current.scaleFactor !== display.scaleFactor
    ) {
      void cancelOcrCapture();
    }
  });

  return (
    <View
      testID="ocr-overlay"
      accessibilityLabel={`OCR 截图框选 ${display.id}`}
      class="flex-1"
      style={{ cursor: 'crosshair', backgroundColor: '#00000033' }}
      captureKeys={['escape']}
      onPanStart={(event) => startSelection(display, event.origin, 'pan')}
      onPanEnd={(event) => {
        if (event.cancelled) {
          void cancelOcrCapture();
          return;
        }
        completeSelection(display, {
          x: event.origin.x + event.translation.x,
          y: event.origin.y + event.translation.y,
        });
      }}
      onPressDown={(event) =>
        startSelection(display, event.pagePosition, 'mouse')
      }
      onPressUp={(event) => {
        if (selectionMode !== 'mouse') return;
        completeSelection(display, event.pagePosition);
      }}
      onMouseMove={(event) => {
        if (event.pressedButton === 'left' && selection()) {
          updateSelection(display, event.pagePosition);
        }
      }}
      onMouseUp={(event) => {
        if (selectionMode !== 'mouse' || event.button !== 'left') return;
        completeSelection(display, event.pagePosition);
      }}
      onPress={() => {}}
      onContextMenu={() => void cancelOcrCapture()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') void cancelOcrCapture();
      }}
    >
      <View
        testID={
          display.primary ? 'ocr-selection-box' : `ocr-selection-${display.id}`
        }
        style={{ ...selectionStyle(), pointerEvents: 'none' }}
      />
      <Text
        style={{ zIndex: 3, pointerEvents: 'none' }}
        class="m-3 self-start rounded-md bg-black/60 px-3 py-2 text-sm text-white"
      >
        拖选区域，Esc 或右键取消
      </Text>
    </View>
  );
}

export function overlayOptions(display: Display): WindowOptions {
  return {
    id: `ocr-capture-${display.id}`,
    kind: 'overlay',
    title: 'OCR 截图框选',
    display: display.id,
    defaultPosition: display.bounds.origin,
    defaultSize: display.bounds.size,
    frame: 'none',
    transparent: true,
    backdrop: 'none',
    shadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    focusable: false,
    activate: false,
    closeOnPress: false,
    closeOnEscape: false,
    closeOnBlur: false,
    level: 'aboveDock',
    taskbar: false,
    workspaces: 'all',
    sizeToContent: false,
    pointerEvents: 'auto',
  };
}

function OcrCaptureCompletion() {
  return (
    <View
      testID="ocr-capture-completion"
      accessibilityLabel="框选完成"
      class="flex-1 items-center justify-center rounded-md border border-border bg-background"
      style={{ pointerEvents: 'none' }}
    >
      <Icon icon={Check} size={16} tint={colors.success} />
    </View>
  );
}

function showCaptureCompletion(feedback: SelectionFeedback) {
  const bounds = displayRect(feedback.display);
  const size = 28;
  const x = bounds.x + feedback.point.x;
  const y = bounds.y + feedback.point.y;
  const window = Window.open(() => <OcrCaptureCompletion />, {
    ...overlayOptions(feedback.display),
    id: `ocr-capture-completion-${feedback.id}`,
    defaultPosition: {
      x: Math.max(
        bounds.x,
        Math.min(x - size / 2, bounds.x + bounds.width - size),
      ),
      y: Math.max(
        bounds.y,
        Math.min(y - size / 2, bounds.y + bounds.height - size),
      ),
    },
    defaultSize: { width: size, height: size },
    pointerEvents: 'none',
  });
  const timer = setTimeout(() => window.close(), 450);
  window.on('close', () => clearTimeout(timer));
}

export async function captureScreenRegion(
  signal?: AbortSignal,
): Promise<CaptureOutput | null> {
  if (capturing || signal?.aborted) return null;
  const available = displays();
  if (available.length === 0) return null;

  capturing = true;
  active = true;
  generation++;
  const currentGeneration = generation;
  const restoreWindows = new Set<WindowRef>();
  selection.set(null);

  try {
    unbindEscape = keymap.bind('escape', () => void cancelOcrCapture(), {
      scope: 'app',
    });
    if (signal) {
      const abort = () => void cancelOcrCapture();
      signal.addEventListener('abort', abort, { once: true });
      detachAbort = () => signal.removeEventListener('abort', abort);
    }
    let escapeRegistered = false;
    try {
      escapeRegistered = await GlobalShortcut.register(
        'escape',
        () => void cancelOcrCapture(),
      );
    } catch {
      escapeRegistered = false;
    }
    if (!active || currentGeneration !== generation || signal?.aborted) {
      if (escapeRegistered) GlobalShortcut.unregister('escape');
      return null;
    }
    globalEscapeRegistered = escapeRegistered;
    await hideAppWindows(restoreWindows, () => !active);
    if (!active || signal?.aborted) return null;

    return await new Promise<CaptureOutput | null>((resolve, reject) => {
      resolveSelection = async (region, feedback) => {
        if (!region || signal?.aborted) {
          resolve(null);
          return;
        }
        try {
          // 框选期间可能重新打开窗口。关闭选择层后，取图前再确认一次。
          await hideAppWindows(restoreWindows, () => signal?.aborted === true);
          if (signal?.aborted) {
            resolve(null);
            return;
          }
          const output = await ScreenCapture.captureRegion(region);
          if (feedback && !signal?.aborted) {
            try {
              showCaptureCompletion(feedback);
            } catch {
              // 提示窗失败不应影响截图结果。
            }
          }
          resolve(output);
        } catch (error) {
          reject(error);
        }
      };
      for (const display of available) {
        const window = Window.open(
          () => <OcrCaptureOverlay display={display} />,
          overlayOptions(display),
        );
        overlayWindows.push(window);
        window.on('close', () => {
          if (active) void cancelOcrCapture();
        });
      }
    });
  } finally {
    if (currentGeneration === generation) {
      active = false;
      releaseSelection();
      overlayWindows.splice(0).forEach((window) => window.close());
      resolveSelection = null;
    }
    for (const window of restoreWindows) {
      if (window.state()?.visible === false) window.show();
    }
    capturing = false;
  }
}
