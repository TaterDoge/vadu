import { host, mount, signal, Text, View } from 'nsh';
import { Window } from 'nsh/desktop';

import { Button } from '@/components/ui/button';
import { notifyOcrFailure, ocrErrorCode } from '@/src/feature/ocr/errors';
import { cancelOcr, ocrRuntime, runOcrAction } from '@/src/feature/ocr/runtime';

const events = signal<string[]>([]);
const record = (event: string) => events.set([...events(), event]);
const screenshotBytes = signal<number[]>([]);
let capturedScreenshot: Uint8Array | null = null;
let recognizeText = 'Hello OCR';
let hold = false;
let holdCapture = false;
let holdPrepare = false;
const pendingRecognition: (() => void)[] = [];
const pendingCapture: (() => void)[] = [];
const pendingPrepare: (() => void)[] = [];

ocrRuntime.cacheDirectory = () => '/models';
ocrRuntime.prepare = async () => {
  record('prepare');
  if (holdPrepare) {
    await new Promise<void>((resolve) => {
      pendingPrepare.push(resolve);
    });
  }
};
ocrRuntime.capture = async (_signal, onCaptureStarted) => {
  record('capture');
  await onCaptureStarted?.();
  record('capture-ready');
  if (holdCapture) {
    await new Promise<void>((resolve) => {
      pendingCapture.push(resolve);
    });
  }
  capturedScreenshot = new Uint8Array([1, 2, 3]);
  return {
    png: capturedScreenshot,
    width: 2,
    height: 2,
    scale: 1,
  };
};
ocrRuntime.recognize = async () => {
  record('recognize:spatial');
  if (hold) {
    await new Promise<void>((resolve) => {
      pendingRecognition.push(resolve);
    });
  }
  return recognizeText;
};
ocrRuntime.cancelNative = () => {
  record('cancel-native');
  return true;
};
ocrRuntime.notify = async (cause) => {
  record(`notify:${ocrErrorCode(cause)}`);
};

function OcrShortcutsFixture() {
  host.on<string>('set-text', (text) => {
    recognizeText = text;
  });
  host.on<boolean>('set-hold', (value) => {
    hold = value;
  });
  host.on<boolean>('set-hold-capture', (value) => {
    holdCapture = value;
  });
  host.on<boolean>('set-hold-prepare', (value) => {
    holdPrepare = value;
  });
  host.on('release-capture', () => {
    pendingCapture.shift()?.();
  });
  host.on('release-prepare', () => {
    pendingPrepare.shift()?.();
  });
  host.on('release', () => {
    pendingRecognition.shift()?.();
  });
  host.on('hide-translate', () => Window.get('translate')?.hide());
  host.on('read-screenshot', () => {
    screenshotBytes.set(Array.from(capturedScreenshot ?? []));
  });
  host.on<unknown>('notify', async (cause) => {
    await notifyOcrFailure(cause);
    record('notified');
  });

  return (
    <View class="flex-1 gap-3 p-4">
      <Button
        testID="ocr-translate"
        onPress={() => void runOcrAction('ocr-translate')}
      >
        OCR 翻译
      </Button>
      <Button testID="ocr-copy" onPress={() => void runOcrAction('ocr-copy')}>
        OCR 复制
      </Button>
      <Button testID="ocr-cancel" onPress={() => cancelOcr()}>
        取消
      </Button>
      <Text testID="ocr-events">{`任务事件 ${JSON.stringify(events())}`}</Text>
      <Text testID="ocr-screenshot">{`截图字节 ${JSON.stringify(screenshotBytes())}`}</Text>
    </View>
  );
}

mount(OcrShortcutsFixture);
