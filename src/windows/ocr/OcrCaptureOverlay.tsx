import {
  cleanup,
  computed,
  effect,
  Image,
  signal,
  Text,
  untracked,
  View,
} from 'nsh';
import {
  type Display,
  displays,
  Window,
  type WindowOptions,
} from 'nsh/desktop';
import { ScreenCapture } from 'vadu-ocr';

import { KubaiIcon } from '@/src/components/KubaiIcon';

import {
  type createSelection,
  displayRect,
  type SelectionResult,
} from './selection';

export function openCaptureOverlay(
  display: Display,
  frozenId: string,
  index: number,
  selection: ReturnType<typeof createSelection>,
) {
  return Window.open(
    () => (
      <OcrCaptureOverlay
        display={display}
        frozenId={frozenId}
        index={index}
        selection={selection}
      />
    ),
    overlayOptions(display),
  );
}

function OcrCaptureOverlay(props: {
  display: Display;
  frozenId: string;
  index: number;
  selection: ReturnType<typeof createSelection>;
}) {
  // 每个覆盖层只服务于创建时的屏幕与框选会话；屏幕变化会取消整次框选。
  const { display, frozenId, index, selection } = props;
  const preview = signal('');
  // 透明遮罩先响应拖选，预览迟到或失败都不影响冻结帧的裁切。
  void ScreenCapture.preview(frozenId, index)
    .then((src) => {
      if (src && !selection.done()) preview.set(src);
    })
    .catch(() => {});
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
      untracked(selection.invalidateLayout);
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
      <If when={!!preview()}>
        <Image
          testID="ocr-snapshot"
          src={preview()}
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
      </If>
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
      <KubaiIcon name="check" size={16} />
    </View>
  );
}

let completionId = 0;

export function showCaptureCompletion(feedback: SelectionResult) {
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
