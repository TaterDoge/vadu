import { signal, Text, View } from 'nsh';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Switch } from '@/components/ui/switch';

import { Settings } from '../../../../feature/settings';
import { defaultOcr } from '../../../../feature/settings/ocr/config';
import { useSettingsPage } from '../../hooks/use-settings-page';

export function OcrSettings() {
  const { ready, error, load, run } =
    useSettingsPage('无法读取识别配置，请稍后重试。');
  const pending = signal(false);
  load(Settings.read);

  const preferences = () => Settings.current()?.ocr ?? defaultOcr;

  async function save(preserveLayout: boolean) {
    if (pending()) return;
    pending.set(true);
    try {
      await run(() => Settings.setOcrPreserveLayout(preserveLayout));
    } finally {
      pending.set(false);
    }
  }

  return (
    <View testID="ocr-settings" class="min-h-0 min-w-0 flex-1 gap-6 p-1">
      <If when={error()}>
        <Alert variant="destructive">
          <AlertDescription>{error()}</AlertDescription>
        </Alert>
      </If>
      <View role="group" accessibilityLabel="OCR 布局" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          识别结果
        </Text>
        <View class="flex-row items-center justify-between gap-3">
          <View class="flex-1 gap-1">
            <Text class="text-sm text-foreground">保留 OCR 布局</Text>
            <Text class="text-xs leading-5 text-muted-foreground">
              开启后使用 Spatial
              格式，翻译时尽量保留行列与空白布局；关闭后只返回识别文本。
            </Text>
          </View>
          <Switch
            testID="ocr-preserve-layout"
            size="sm"
            accessibilityLabel="保留 OCR 布局"
            checked={preferences().preserveLayout}
            disabled={!ready() || pending()}
            onChange={({ checked }) => void save(checked)}
          />
        </View>
        <Text class="text-xs leading-5 text-muted-foreground">
          本机使用 PP-OCRv6 Tiny FP32
          识别中、英与拉丁文字，并按需加载日文、韩文识别器。模型首次使用时下载并保存在应用数据目录；截图只在内存中处理，识别后清理。
        </Text>
      </View>
    </View>
  );
}
