import { Scroll, Text } from 'nsh';

import { Button } from '@/components/ui/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { KubaiIcon } from '@/src/components/KubaiIcon';
import { ocrModels } from '@/src/feature/ocr/models';

const status = {
  idle: '等待检查本地模型',
  base: '正在准备本地模型…',
  extra: '中英文已可用，正在准备日语和韩语模型…',
  ready: '支持中文、英文、日文、韩文及其他拉丁文字',
  failed: '模型下载失败，请检查网络和可用磁盘空间。',
  partial: '中英文已可用，日语或韩语模型未下载完成。',
};

export function OcrSettings() {
  return (
    <Scroll testID="ocr-settings" class="min-h-0 flex-1 p-1">
      <Item variant="outline" role="group" accessibilityLabel="截图识别">
        <ItemMedia variant="icon">
          <KubaiIcon name="scan-text" size={18} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>截图识别</ItemTitle>
          <ItemDescription>{status[ocrModels.phase()]}</ItemDescription>
        </ItemContent>
        <If when={ocrModels.phase() === 'ready'}>
          <Text class="rounded-full bg-muted px-3 py-1 text-xs text-foreground">
            离线可用
          </Text>
        </If>
        <If
          when={
            ocrModels.phase() === 'failed' || ocrModels.phase() === 'partial'
          }
        >
          <ItemActions>
            <Button size="sm" onPress={ocrModels.start}>
              重试下载
            </Button>
          </ItemActions>
        </If>
      </Item>
    </Scroll>
  );
}
