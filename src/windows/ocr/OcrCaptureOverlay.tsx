import { cleanup, computed, effect, Image, Text, untracked, View } from 'nsh';
import {
  type Display,
  displays,
  Window,
  type WindowOptions,
} from 'nsh/desktop';
import { type FrozenDisplay } from 'vadu-ocr';

import { Check, Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import {
  type createSelection,
  displayRect,
  type SelectionResult,
} from './selection';

export function openCaptureOverlay(
  display: Display,
  snapshot: FrozenDisplay,
  selection: ReturnType<typeof createSelection>,
) {
  return Window.open(
    () => (
      <OcrCaptureOverlay
        display={display}
        snapshot={snapshot}
        selection={selection}
      />
    ),
    overlayOptions(display),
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
