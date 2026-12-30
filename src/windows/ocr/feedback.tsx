import { Text, View } from 'nsh';
import { displays, Window } from 'nsh/desktop';

import { notifyOcrFailure } from '../../feature/ocr/errors';

const id = 'ocr-failure-hint';

// 系统没有接收通知时，用不抢焦点、鼠标可穿透的短提示，避免打断用户操作。
export async function reportOcrFailure(cause: unknown) {
  const message = await notifyOcrFailure(cause);
  if (!message) return;
  try {
    const screens = displays();
    const screen = screens.find((item) => item.primary) ?? screens[0];
    if (!screen) return;
    const { origin, size } = screen.visibleBounds;
    const width = Math.min(360, size.width);
    Window.get(id)?.close();
    const hint = Window.open(
      () => (
        <View
          testID="ocr-failure-hint"
          role="alert"
          class="flex-1 justify-center gap-1 rounded-md border border-border bg-background px-4"
        >
          <Text class="text-sm font-semibold text-foreground">
            OCR 识别失败
          </Text>
          <Text class="text-xs text-muted-foreground">{message}</Text>
        </View>
      ),
      {
        id,
        kind: 'overlay',
        display: screen.id,
        frame: 'none',
        defaultPosition: {
          x: origin.x + (size.width - width) / 2,
          y: origin.y + 24,
        },
        defaultSize: { width, height: 80 },
        transparent: true,
        level: 'floating',
        taskbar: false,
        focusable: false,
        activate: false,
        pointerEvents: 'none',
      },
    );
    const timer = setTimeout(() => hint.close(), 4000);
    hint.on('close', () => clearTimeout(timer));
  } catch {
    // 宿主退出时可能已不能创建窗口。
  }
}
