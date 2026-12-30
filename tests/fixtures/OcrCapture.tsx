import { host, mount, signal, Text, View } from 'nsh';
import { GlobalShortcut, Window, windows } from 'nsh/desktop';
import { Ocr, ScreenCapture } from 'vadu-ocr';

import { Button } from '@/components/ui/button';
import {
  cancelOcrCapture,
  captureScreenRegion,
} from '@/src/windows/ocr/capture';
import { overlayOptions } from '@/src/windows/ocr/OcrCaptureOverlay';
import { intersectRegion, selectionRegion } from '@/src/windows/ocr/selection';

const visibleAtCapture = signal<string[] | null>(null);
const duplicateIgnored = signal(false);
const freezeCount = signal(0);
const releaseCount = signal(0);
let holdCrop = false;
const pendingCrop: (() => void)[] = [];
const transparentPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// 用独立测试窗读取结果，不必为断言重新打开已隐藏的设置窗。
function showResult(result: unknown) {
  Window.open(
    () => (
      <View>
        <Text>{`OCR 结果 ${JSON.stringify(result)}`}</Text>
        <Text>{`取图时可见窗口 ${JSON.stringify(visibleAtCapture())}`}</Text>
        <Text testID="ocr-freeze-stats">{`冻结次数 ${freezeCount()} 释放次数 ${releaseCount()}`}</Text>
        <If when={duplicateIgnored()}>
          <Text>重复触发已忽略</Text>
        </If>
      </View>
    ),
    { id: 'ocr-test-result', activate: false, focusable: false },
  );
}

async function runCapture(openWindow = false) {
  try {
    const output = await captureScreenRegion(undefined, () => {
      visibleAtCapture.set(
        windows()
          .filter((window) => window.state()?.visible)
          .map((window) => window.id),
      );
      if (openWindow)
        Window.open(() => <Text>Translate</Text>, { id: 'translate' });
    });
    if (!output) return showResult(null);
    try {
      const text = await Ocr.recognize(
        '',
        output.id,
        output.region,
        'capture-test',
      );
      showResult(JSON.parse(text));
    } catch (error) {
      ScreenCapture.releaseFrozen(output.id);
      throw error;
    }
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String(error.code)
        : 'ERR_VADU_OCR_CAPTURE_UNKNOWN';
    showResult({ error: code });
  }
}

function OcrCaptureFixture() {
  GlobalShortcut.register = async () => true;
  GlobalShortcut.unregister = () => {};
  const freeze = ScreenCapture.freeze;
  let mismatch = false;
  host.on('mismatch', () => {
    mismatch = true;
  });
  ScreenCapture.freeze = async (layout) => {
    const capture = await freeze(layout);
    freezeCount.set(freezeCount() + 1);
    // 测试宿主没有真实屏幕快照，按当前显示器布局补上静态遮罩图片。
    return {
      ...capture,
      displays: layout.map((display) => ({
        scale: display.scaleFactor,
        x: display.bounds.origin.x,
        y: display.bounds.origin.y,
        pointWidth: display.bounds.size.width + (mismatch ? 10 : 0),
        pointHeight: display.bounds.size.height,
      })),
    };
  };
  let holdPreview = false;
  const pendingPreviews: (() => void)[] = [];
  host.on('hold-preview', () => {
    holdPreview = true;
  });
  host.on('release-preview', () => {
    holdPreview = false;
    for (const resolve of pendingPreviews.splice(0)) resolve();
  });
  ScreenCapture.preview = async () => {
    if (holdPreview)
      await new Promise<void>((resolve) => pendingPreviews.push(resolve));
    return transparentPng;
  };
  const recognize = Ocr.recognize;
  Ocr.recognize = async (...args) => {
    if (holdCrop) {
      await new Promise<void>((resolve) => pendingCrop.push(resolve));
    }
    return recognize(...args);
  };
  const releaseFrozen = ScreenCapture.releaseFrozen;
  ScreenCapture.releaseFrozen = (id) => {
    releaseCount.set(releaseCount() + 1);
    return releaseFrozen(id);
  };
  host.on('open-capture-windows', () => {
    Window.open(() => <Text>Translate</Text>, { id: 'translate' });
    Window.open(() => <Text>划词浮标</Text>, {
      id: 'selection-icon',
      kind: 'panel',
      activate: false,
      focusable: false,
    });
    Window.open(() => <Text>原本隐藏</Text>, { id: 'hidden' }).hide();
  });
  host.on('hold-crop', () => {
    holdCrop = true;
  });
  host.on('release-crop', () => {
    pendingCrop.shift()?.();
  });
  host.on('reopen-settings', () => Window.get('main')?.focus());
  host.on('reopen-translate', () => Window.get('translate')?.show());
  host.on('cancel-capture', () => void cancelOcrCapture());
  host.on('duplicate-capture', () => {
    void captureScreenRegion().then((value) =>
      duplicateIgnored.set(value === null),
    );
  });
  return (
    <View class="flex-1 gap-3 p-4">
      <Button testID="ocr-start" onPress={() => void runCapture()}>
        开始框选
      </Button>
      <Button testID="ocr-start-early" onPress={() => void runCapture(true)}>
        开始框选并先开窗
      </Button>
      <Button
        testID="ocr-geometry"
        onPress={() => {
          const selected = selectionRegion({ x: 120, y: 20 }, { x: 20, y: 80 });
          const intersection = intersectRegion(selected, {
            x: 0,
            y: 0,
            width: 100,
            height: 100,
          });
          showResult({ selected, intersection });
        }}
      >
        跨屏几何
      </Button>
      <Button
        testID="ocr-window-options"
        onPress={() => {
          const options = overlayOptions({
            id: 'probe',
            bounds: {
              origin: { x: 0, y: 0 },
              size: { width: 100, height: 100 },
            },
            visibleBounds: {
              origin: { x: 0, y: 0 },
              size: { width: 100, height: 100 },
            },
            primary: true,
            name: '',
            scaleFactor: 1,
            cutouts: [],
          });
          showResult({
            kind: options.kind,
            activate: options.activate,
            focusable: options.focusable,
            pointerEvents: options.pointerEvents,
          });
        }}
      >
        框选窗选项
      </Button>
    </View>
  );
}

mount(OcrCaptureFixture);
