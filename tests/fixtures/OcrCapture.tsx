import { host, mount, signal, Text, View } from 'nsh';
import { GlobalShortcut, Window, windows } from 'nsh/desktop';
import { ScreenCapture } from 'vadu-ocr';

import { Button } from '@/components/ui/button';
import {
  cancelOcrCapture,
  captureScreenRegion,
  intersectRegion,
  overlayOptions,
  selectionRegion,
} from '@/src/windows/ocr/OcrCaptureOverlay';

const result = signal('');
const visibleAtCapture = signal<string[] | null>(null);
const duplicate = signal('');
const active = signal(false);

async function runCapture() {
  result.set('');
  active.set(true);
  try {
    const output = await captureScreenRegion();
    result.set(`OCR 结果 ${JSON.stringify(output)}`);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String(error.code)
        : 'ERR_VADU_OCR_CAPTURE_UNKNOWN';
    result.set(`OCR 结果 ${JSON.stringify({ error: code })}`);
  } finally {
    active.set(false);
  }
}

function OcrCaptureFixture() {
  GlobalShortcut.register = async () => true;
  GlobalShortcut.unregister = () => {};
  const captureRegion = ScreenCapture.captureRegion;
  ScreenCapture.captureRegion = (region) => {
    visibleAtCapture.set(
      windows()
        .filter((window) => window.state()?.visible)
        .map((window) => window.id),
    );
    return captureRegion(region);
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
  host.on('reopen-translate', () => Window.get('translate')?.show());
  host.on('cancel-capture', () => void cancelOcrCapture());
  host.on('duplicate-capture', () => {
    void captureScreenRegion().then((value) =>
      duplicate.set(value === null ? '重复触发已忽略' : '重复触发未忽略'),
    );
  });
  return (
    <View class="flex-1 gap-3 p-4">
      <Button testID="ocr-start" onPress={() => void runCapture()}>
        开始框选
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
          result.set(`OCR 结果 ${JSON.stringify({ selected, intersection })}`);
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
          result.set(
            `OCR 结果 ${JSON.stringify({ kind: options.kind, activate: options.activate, focusable: options.focusable, pointerEvents: options.pointerEvents })}`,
          );
        }}
      >
        框选窗选项
      </Button>
      <Text testID="ocr-active">{active() ? '框选忙碌' : '框选空闲'}</Text>
      <Text testID="ocr-duplicate-result">{duplicate()}</Text>
      <Text testID="ocr-result">{result()}</Text>
      <Text>{`取图时可见窗口 ${JSON.stringify(visibleAtCapture())}`}</Text>
    </View>
  );
}

mount(OcrCaptureFixture);
