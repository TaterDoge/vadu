import { Text, View } from 'nsh';

import { Button } from '@/components/ui/button';
import { ocrModels } from '@/src/feature/ocr/models';

const status = {
  idle: '等待检查本地模型',
  base: '正在检查并下载缺少的基础模型…',
  extra: '基础模型已就绪，正在准备日语和韩语模型…',
  ready: '全部模型已就绪，可离线识别。',
  failed: '基础模型准备失败，请检查网络和可用磁盘空间。',
  partial: '基础模型可用，日语或韩语模型未下载完成。',
};

export function OcrSettings() {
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
          当前使用 PP-OCRv6 Tiny FP32
          识别中、英与拉丁文字，并按需加载日文、韩文识别器。截图只在内存中处理，识别后清理。
        </Text>
      </View>
      <View
        role="group"
        accessibilityLabel="本地模型"
        class="items-start gap-3"
      >
        <Text class="text-sm font-semibold text-foreground">本地模型</Text>
        <Text class="text-xs leading-5 text-muted-foreground">
          模型共约 30 MB，保存在应用数据目录。启动或返回设置窗口时，Vadu
          会在后台补齐缺失或损坏的文件。
        </Text>
        <Text class="text-sm text-foreground">{status[ocrModels.phase()]}</Text>
        <If
          when={
            ocrModels.phase() === 'failed' || ocrModels.phase() === 'partial'
          }
        >
          <Button size="sm" onPress={ocrModels.start}>
            重试下载
          </Button>
        </If>
      </View>
    </View>
  );
}
