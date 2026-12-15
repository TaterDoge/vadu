import { Text, View } from 'nsh';

import { Settings } from '../../../../feature/settings';
import { defaultGeneral } from '../../../../feature/settings/general/config';

export function OcrSettings() {
  const preferences = () => Settings.current()?.general ?? defaultGeneral;
  return (
    <View testID="ocr-settings" class="min-h-0 min-w-0 flex-1 gap-6 p-1">
      <View role="group" accessibilityLabel="OCR 识别" class="gap-3">
        <Text
          role="header"
          accessibilityLevel={2}
          class="text-sm font-semibold text-foreground"
        >
          识别结果
        </Text>
        <Text class="text-sm text-foreground">保留 Spatial 排版</Text>
        <Text class="text-xs leading-5 text-muted-foreground">
          识别结果使用 Spatial
          格式，翻译时尽量保留换行、缩进与列间空白，并直接使用识别文本。
        </Text>
        <Text class="text-xs leading-5 text-muted-foreground">
          {preferences().ocrEngine === 'vision'
            ? '当前使用 macOS Vision 在系统框架内离线识别，无需下载模型。'
            : '当前使用 PP-OCRv6 Tiny FP32 识别中、英与拉丁文字，并按需加载日文、韩文识别器；模型首次使用时下载并保存在应用数据目录。'}
          引擎可在通用设置中切换；截图只在内存中处理，识别后清理。
        </Text>
      </View>
    </View>
  );
}
