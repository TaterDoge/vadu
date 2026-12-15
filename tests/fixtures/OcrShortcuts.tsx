import { host, mount, signal, Text, View } from 'nsh';
import { Window } from 'nsh/desktop';

import { Button } from '@/components/ui/button';
import { cancelOcr, ocrRuntime, runOcrAction } from '@/src/app/ocr';
import { notifyOcrFailure, ocrErrorCode } from '@/src/feature/ocr/errors';

const events = signal<string[]>([]);
const seenEnginesSignal = signal<string[]>([]);
const record = (event: string) => events.set([...events(), event]);
let frameId = 0;
ocrRuntime.release = (id) => {
  record('release:' + id);
  return true;
};
let recognizeText = 'Hello OCR';
let hold = false;
let holdCapture = false;
let holdPrepare = false;
const pendingRecognition: (() => void)[] = [];
const pendingCapture: (() => void)[] = [];
const pendingPrepare: (() => void)[] = [];

ocrRuntime.cacheDirectory = () => '/models';
const seenEngines: string[] = [];
ocrRuntime.prepare = async (_cacheDir, engine) => {
  seenEngines.push(`prepare:${engine}`);
  record('prepare');
  if (holdPrepare) {
    await new Promise<void>((resolve) => {
      pendingPrepare.push(resolve);
    });
  }
};
ocrRuntime.capture = async (_signal, onCaptureReady) => {
  record('capture');
  await onCaptureReady?.();
  record('capture-ready');
  if (holdCapture) {
    await new Promise<void>((resolve) => {
      pendingCapture.push(resolve);
    });
  }
  return { id: String(++frameId), region: { x: 0, y: 0, width: 2, height: 2 } };
};
ocrRuntime.recognize = async (_cacheDir, _shot, engine) => {
  seenEngines.push(`recognize:${engine}`);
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
  host.on('read-engines', () => {
    seenEnginesSignal.set([...seenEngines]);
  });
  host.on('release', () => {
    pendingRecognition.shift()?.();
  });
  host.on('hide-translate', () => Window.get('translate')?.hide());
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
      <Text testID="ocr-engines">{`OCR 引擎 ${JSON.stringify(seenEnginesSignal())}`}</Text>
    </View>
  );
}

mount(OcrShortcutsFixture);
