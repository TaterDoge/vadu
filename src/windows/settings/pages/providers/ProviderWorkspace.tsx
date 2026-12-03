import { ScanText, Server } from 'lucide';
import { Scroll, type Signal, View } from 'nsh';

import {
  Empty,
  EMPTY_ICON,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Icon } from '@/lib/ui/icons';
import { colors } from '@/lib/ui/theme';

import type { ProviderProfile } from '../../../../feature/settings/providers/config';
import { ProviderEditor } from './ProviderEditor';
import { ProviderList } from './ProviderList';
import type { Capability } from './ProvidersPage';

export function ProviderWorkspace(props: {
  providers: () => ProviderProfile[];
  capability: () => Capability;
  compact: Signal<boolean>;
  query: Signal<string>;
  filter: Signal<string>;
  selectedId: Signal<string>;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onCreated: () => void;
  onDeleted: () => void;
}) {
  return (
    <View
      class="min-h-0 min-w-0 flex-1 gap-2"
      classList={{ 'flex-row': !props.compact() }}
      onLayout={({ bounds }) => props.compact.set(bounds.size.width < 440)}
    >
      <ProviderList
        providers={props.providers}
        capability={props.capability}
        compact={props.compact}
        query={props.query}
        filter={props.filter}
        selectedId={props.selectedId}
        onSelect={props.onSelect}
        onAdd={props.onAdd}
      />
      <Scroll
        scrollbar={false}
        testID="provider-editor-scroll"
        class="min-h-0 min-w-0 flex-1 p-1"
        contentClass="grow"
      >
        <If when={!props.selectedId()}>
          <ProviderEmptyState capability={props.capability} />
        </If>
        {/* 按 ID 挂载，切换时清理编辑状态，排序时保留草稿。 */}
        <Each of={props.selectedId() ? [props.selectedId()] : []}>
          {(id) => (
            <ProviderEditor
              profileId={id()}
              onCreated={props.onCreated}
              onDeleted={props.onDeleted}
            />
          )}
        </Each>
      </Scroll>
    </View>
  );
}

function ProviderEmptyState(props: { capability: () => Capability }) {
  const translation = () => props.capability() === '翻译';
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon
            icon={translation() ? Server : ScanText}
            size={EMPTY_ICON}
            tint={colors.foreground}
          />
        </EmptyMedia>
        <EmptyTitle>
          {translation()
            ? '选择或新增服务商'
            : `${props.capability()}服务尚未接入`}
        </EmptyTitle>
        <EmptyDescription>
          {translation()
            ? '在这里配置接口地址、模型和 API Key。'
            : '切换到「翻译」可管理翻译服务商。'}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
