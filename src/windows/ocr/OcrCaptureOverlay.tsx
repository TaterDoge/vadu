import {
  cleanup,
  computed,
  effect,
  Image,
  keymap,
  Text,
  untracked,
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
import {
  type FrozenCapture,
  type FrozenDisplay,
  ScreenCapture,
  type ScreenRegion,
} from 'vadu-ocr';

import { Check, Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import {
  createSelection,
  displayRect,
  type SelectionResult,
} from './selection';

// 取图和窗口恢复结束后才允许下一次框选。
let cancelSelection: (() => void) | undefined;
let completionId = 0;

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

function OcrCaptureOverlay(props: {
  display: Display;
  snapshot: FrozenDisplay;
  selection: ReturnType<typeof createSelection>;
}) {
  // 每个覆盖层只服务于创建时的屏幕与框选会话；屏幕变化会取消整次框选。
  const { display, snapshot, selection } = props;
  const selectionStyle = computed(() => {
    const local = selection.localRegion(display);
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

  cleanup(selection.cancel);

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
      untracked(selection.cancel);
    }
  });

  return (
    <View
      testID="ocr-overlay"
      accessibilityLabel={`OCR 截图框选 ${display.id}`}
      class="flex-1"
      style={{ cursor: 'crosshair' }}
      captureKeys={['escape']}
      onPanStart={(event) => selection.start(display, event.origin, 'pan')}
      onPanEnd={(event) => {
        if (event.cancelled) {
          selection.cancel();
          return;
        }
        selection.complete(display, {
          x: event.origin.x + event.translation.x,
          y: event.origin.y + event.translation.y,
        });
      }}
      onPressDown={(event) =>
        selection.start(display, event.pagePosition, 'mouse')
      }
      onPressUp={(event) => {
        selection.complete(display, event.pagePosition, 'mouse');
      }}
      onMouseMove={(event) => {
        if (event.pressedButton === 'left')
          selection.update(display, event.pagePosition);
      }}
      onMouseUp={(event) => {
        if (event.button === 'left')
          selection.complete(display, event.pagePosition, 'mouse');
      }}
      onPress={() => {}}
      onContextMenu={() => selection.cancel()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') selection.cancel();
      }}
    >
      <Image
        testID="ocr-snapshot"
        src={snapshot.src}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: display.bounds.size.width,
          height: display.bounds.size.height,
          objectFit: 'fill',
          pointerEvents: 'none',
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: display.bounds.size.width,
          height: display.bounds.size.height,
          backgroundColor: '#00000033',
          pointerEvents: 'none',
        }}
      />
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
    level: 'screenSaver',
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

function showCaptureCompletion(feedback: SelectionResult) {
  const bounds = displayRect(feedback.display);
  const size = 28;
  const x = bounds.x + feedback.point.x;
  const y = bounds.y + feedback.point.y;
  const window = Window.open(() => <OcrCaptureCompletion />, {
    ...overlayOptions(feedback.display),
    id: `ocr-capture-completion-${++completionId}`,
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
        const window = Window.open(
          () => (
            <OcrCaptureOverlay
              display={display}
              snapshot={snapshot}
              selection={selection}
            />
          ),
          overlayOptions(display),
        );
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
