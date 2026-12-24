import { mount, signal, View } from 'nsh';

import { Button } from '@/components/ui/button';

import { Tag } from '../../src/components/Tag';

function TagFixture() {
  const expanded = signal(false);
  return (
    <View class="flex-1 gap-4 bg-card p-4">
      <View class="flex-row items-center gap-2">
        <Tag>neutral</Tag>
        <Tag tone="primary">primary</Tag>
        <Tag tone="info">info</Tag>
        <Tag tone="success">success</Tag>
        <Tag tone="warning">warning</Tag>
        <Tag tone="destructive">destructive</Tag>
      </View>
      <View class="flex-row items-center gap-2">
        <Tag
          testID="status"
          size={expanded() ? 'lg' : 'sm'}
          radius={expanded() ? 'full' : 4}
          tone={expanded() ? 'success' : 'destructive'}
        >
          {expanded() ? '正常' : '失效'}
        </Tag>
        <Tag radius={0} style={{ width: 60, textAlign: 'center' }}>
          直角
        </Tag>
        <Button testID="change-tag" onPress={() => expanded.set(!expanded())}>
          切换标签
        </Button>
      </View>
    </View>
  );
}

mount(TagFixture);
